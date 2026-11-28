import { RefreshCw, Share2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, type Board, type Group, type LeaderboardEntry, api } from '@/api/client';
import { LEVELS, type Level } from '@/engine';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Segmented } from '@/components/ui/segmented';
import { localDate } from '@/shared/score';
import { useAccount } from '@/lib/account-context';
import { LEVEL_INFO } from '@/lib/levels';
import { cn, formatTime } from '@/lib/utils';

interface GroupScreenProps {
  group: Group;
  onBack: () => void;
  onLeft: () => void;
}

function dailyDetail(e: LeaderboardEntry): string {
  const parts = [`solved in ${formatTime(e.elapsedMs!)}`];
  if (e.hints) parts.push(`${e.hints} ${e.hints === 1 ? 'hint' : 'hints'}`);
  if (e.mistakes) parts.push(`${e.mistakes} ${e.mistakes === 1 ? 'mistake' : 'mistakes'}`);
  return parts.join(' · ');
}

export function GroupScreen({ group, onBack, onLeft }: GroupScreenProps) {
  const { refresh } = useAccount();
  const [board, setBoard] = useState<Board>('daily');
  const [level, setLevel] = useState<Level>('normal');
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const params = board === 'daily' ? { board, level, date: localDate() } : { board };
      setEntries((await api.leaderboard(group.id, params)).entries);
    } catch (e) {
      setEntries([]);
      setError(e instanceof ApiError ? e.message : 'Could not load the scoreboard. Are you online?');
    }
  }, [board, level, group.id]);

  useEffect(() => {
    setEntries(null);
    void load();
  }, [load]);

  // Others finish while you look away: reload when the app comes back.
  useEffect(() => {
    const onVisible = () => !document.hidden && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  const inviteUrl = `${location.origin}/join/${group.inviteCode}`;
  const share = async () => {
    const text = `Join my Sudoku group “${group.name}”: ${inviteUrl} (code ${group.inviteCode})`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Sudoku group invite', text, url: inviteUrl });
        return;
      }
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Share sheet dismissed.
    }
  };

  return (
    <Screen title={group.name} onBack={onBack}>
      <section className="flex items-center gap-3 rounded-xl border bg-card p-4">
        <div className="flex-1">
          <p className="text-xs text-muted-foreground">Invite code</p>
          <p className="font-mono text-xl font-semibold tracking-widest">{group.inviteCode}</p>
        </div>
        <Button variant="outline" onClick={() => void share()}>
          <Share2 />
          {copied ? 'Copied' : 'Invite'}
        </Button>
      </section>

      <div className="flex flex-col gap-2">
        <Segmented
          label="Scoreboard"
          value={board}
          onChange={setBoard}
          options={[
            { value: 'daily', label: 'Today' },
            { value: 'weekly', label: 'This week' },
            { value: 'alltime', label: 'All time' },
          ]}
        />
        {board === 'daily' && (
          <Segmented
            label="Daily puzzle level"
            value={level}
            onChange={setLevel}
            options={LEVELS.map((l) => ({ value: l, label: LEVEL_INFO[l].label }))}
          />
        )}
      </div>

      <div className="-mb-4 flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => void load()}>
          <RefreshCw />
          Refresh
        </Button>
      </div>
      <section aria-label="Scores" aria-busy={entries === null} className="flex flex-col divide-y rounded-xl border bg-card">
        {entries === null ? (
          <p className="p-4 text-sm text-muted-foreground">Loading…</p>
        ) : entries.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            {error ??
              (board === 'daily'
                ? `Nobody has finished today’s ${LEVEL_INFO[level].label} puzzle yet.`
                : 'No scores yet.')}
          </p>
        ) : (
          entries.map((e) => (
            <div key={e.userId} className={cn('flex items-center gap-3 p-4', e.isYou && 'bg-cell-peer')}>
              <span className="w-6 text-center text-sm font-semibold tabular-nums text-muted-foreground">
                {e.rank}
              </span>
              <span className="flex-1">
                <span className="block font-medium">
                  {e.name}
                  {e.isYou && <span className="text-muted-foreground"> (you)</span>}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {board === 'daily'
                    ? dailyDetail(e)
                    : `${e.games} ${e.games === 1 ? 'game' : 'games'}`}
                </span>
              </span>
              <span className="font-semibold tabular-nums">
                {board === 'daily' ? formatTime(e.totalMs!) : `${e.score} pts`}
              </span>
            </div>
          ))
        )}
      </section>

      <p className="px-1 text-xs text-muted-foreground">
        {board === 'daily'
          ? 'Everyone gets the same puzzle each day. Fastest total time wins: each hint adds 30 seconds and each mistake 10.'
          : 'Points come from games played while signed in: level base points × speed against par, using the total time with penalties.'}
      </p>

      <Button variant="ghost" className="text-destructive" onClick={() => setConfirmLeave(true)}>
        Leave group
      </Button>

      <Dialog open={confirmLeave} onOpenChange={setConfirmLeave}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Leave “{group.name}”?</DialogTitle>
            <DialogDescription>
              You can rejoin later with the invite code.
              {group.isOwner && ' You own this group, so it passes to the longest-standing member.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              size="lg"
              variant="destructive"
              onClick={async () => {
                try {
                  await api.leaveGroup(group.id);
                  await refresh();
                  onLeft();
                } catch (e) {
                  setConfirmLeave(false);
                  setError(e instanceof ApiError ? e.message : 'Could not leave the group. Are you online?');
                }
              }}
            >
              Leave group
            </Button>
            <Button size="lg" variant="outline" onClick={() => setConfirmLeave(false)}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Screen>
  );
}
