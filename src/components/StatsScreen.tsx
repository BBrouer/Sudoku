import { useState } from 'react';
import { LEVELS } from '@/engine';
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
import { type Stats, averageMs, winRate } from '@/game/stats';
import { LEVEL_INFO } from '@/lib/levels';
import { cn, formatTime } from '@/lib/utils';

interface StatsScreenProps {
  stats: Stats;
  onReset: () => void;
  onBack: () => void;
}

export function StatsScreen({ stats, onReset, onBack }: StatsScreenProps) {
  const [confirm, setConfirm] = useState(false);
  const time = (ms: number | null) => (ms === null ? '–' : formatTime(ms));

  return (
    <Screen title="Statistics" onBack={onBack}>
      {LEVELS.map((level) => {
        const s = stats[level];
        const info = LEVEL_INFO[level];
        const rate = winRate(s);
        const items: [string, string][] = [
          ['Started', String(s.started)],
          ['Won', String(s.won)],
          ['Win rate', rate === null ? '–' : `${Math.round(rate * 100)}%`],
          ['Best time', time(s.bestMs)],
          ['Average', time(averageMs(s))],
          ['Streak', `${s.currentStreak} (best ${s.bestStreak})`],
        ];
        return (
          <section key={level} aria-label={`${info.label} statistics`} className="rounded-xl border bg-card p-4">
            <h2 className="mb-3 flex items-center gap-2 font-semibold">
              <span className={cn('size-2.5 rounded-full', info.bg)} aria-hidden />
              {info.label}
            </h2>
            <dl className="grid grid-cols-3 gap-x-2 gap-y-3">
              {items.map(([label, value]) => (
                <div key={label} className="flex flex-col">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-sm font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
      <p className="px-1 text-xs text-muted-foreground">
        Times are total times: each hint adds 30 seconds and each mistake 10. Stats are stored on this device.
      </p>
      <Button variant="outline" onClick={() => setConfirm(true)}>
        Reset statistics
      </Button>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset statistics?</DialogTitle>
            <DialogDescription>This clears all statistics and best times on this device.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              size="lg"
              variant="destructive"
              onClick={() => {
                onReset();
                setConfirm(false);
              }}
            >
              Reset
            </Button>
            <Button size="lg" variant="outline" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Screen>
  );
}
