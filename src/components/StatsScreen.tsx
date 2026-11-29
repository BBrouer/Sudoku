import { Check, ChevronDown, ChevronRight, Lightbulb, Pencil, X } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { LEVELS, TECHNIQUE_LEVEL, type Technique } from '@/engine';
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
import { type GameRecord, HISTORY_LIMIT, type Period, bestByLevel, isClean, practise, progress } from '@/game/history';
import { HINT_PENALTY_MS, MISTAKE_PENALTY_MS, computeScore } from '@/shared/score';
import { LEVEL_INFO } from '@/lib/levels';
import { TECHNIQUE_NAME } from '@/lib/techniques';
import { cn, formatPenalty, formatTime } from '@/lib/utils';

interface StatsScreenProps {
  history: GameRecord[];
  onReset: () => void;
  onLearn: (technique: Technique) => void;
  onBack: () => void;
}

const RECENT = 20;

export function StatsScreen({ history, onReset, onLearn, onBack }: StatsScreenProps) {
  const [confirm, setConfirm] = useState(false);

  return (
    <Screen title="Statistics" onBack={onBack}>
      {history.length === 0 ? (
        <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
          Finish a game to see your progress here: how often you solve cleanly, which techniques you needed hints for,
          and your best times.
        </p>
      ) : (
        <>
          <Progress history={history} />
          <Practise history={history} onLearn={onLearn} />
          <BestTimes history={history} />
          <Recent history={history} />
        </>
      )}

      <p className="px-1 text-xs text-muted-foreground">
        Times are total times: each hint adds 30 seconds and each mistake 10. Your last {HISTORY_LIMIT} games are kept on this
        device.
      </p>
      {history.length > 0 && (
        <Button variant="outline" onClick={() => setConfirm(true)}>
          Reset statistics
        </Button>
      )}

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset statistics?</DialogTitle>
            <DialogDescription>This clears your game history and best times on this device.</DialogDescription>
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

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h2 className="px-1 text-sm font-medium text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

const one = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

/** Lower is better for hints and mistakes. */
function Trend({ now, before }: { now: number; before: number | undefined }) {
  if (before === undefined) return <span className="text-muted-foreground">no earlier games</span>;
  if (one(now) === one(before)) return <span className="text-muted-foreground">same as before</span>;
  const better = now < before;
  return (
    <span className={better ? 'text-level-novice' : 'text-destructive'}>
      {better ? 'down' : 'up'} from {one(before)}
    </span>
  );
}

function Progress({ history }: { history: GameRecord[] }) {
  const { recent, before } = progress(history);
  const r = recent as Period;
  const tiles = [
    {
      label: 'Clean solves',
      value: `${r.clean}/${r.games}`,
      note: before ? (
        <span className="text-muted-foreground">
          was {before.clean}/{before.games}
        </span>
      ) : (
        <span className="text-muted-foreground">no hints or mistakes</span>
      ),
    },
    { label: 'Hints per game', value: one(r.hintsPerGame), note: <Trend now={r.hintsPerGame} before={before?.hintsPerGame} /> },
    {
      label: 'Mistakes per game',
      value: one(r.mistakesPerGame),
      note: <Trend now={r.mistakesPerGame} before={before?.mistakesPerGame} />,
    },
  ];
  return (
    <Section title={`Your progress · last ${r.games} ${r.games === 1 ? 'game' : 'games'}`}>
      <div className="grid grid-cols-3 gap-2">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col gap-1 rounded-xl border bg-card p-3">
            <span className="text-xs text-muted-foreground">{t.label}</span>
            <span className="text-xl font-semibold tabular-nums">{t.value}</span>
            <span className="text-[11px] leading-tight">{t.note}</span>
          </div>
        ))}
      </div>
    </Section>
  );
}

function Practise({ history, onLearn }: { history: GameRecord[]; onLearn: (t: Technique) => void }) {
  const items = practise(history).slice(0, 5);
  return (
    <Section title="Practise these">
      {items.length === 0 ? (
        <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
          You haven’t needed a hint for any technique yet.
        </p>
      ) : (
        <div className="flex flex-col divide-y rounded-xl border bg-card">
          {items.map(({ technique, count }) => (
            <button
              key={technique}
              type="button"
              onClick={() => onLearn(technique)}
              className="flex items-center gap-3 p-4 text-left hover:bg-accent"
            >
              <span className={cn('size-2.5 rounded-full', LEVEL_INFO[TECHNIQUE_LEVEL[technique]].bg)} aria-hidden />
              <span className="flex-1">
                <span className="block font-medium">{TECHNIQUE_NAME[technique]}</span>
                <span className="block text-xs text-muted-foreground">
                  {count} {count === 1 ? 'hint' : 'hints'} · learn how it works
                </span>
              </span>
              <ChevronRight className="size-5 text-muted-foreground" />
            </button>
          ))}
        </div>
      )}
    </Section>
  );
}

function Markers({ r }: { r: GameRecord }) {
  return (
    <span className="flex items-center gap-2 text-xs text-muted-foreground [&_svg]:size-3.5">
      {isClean(r) && (
        <span className="flex items-center gap-0.5 text-level-novice" title="Clean solve">
          <Check aria-hidden />
          <span className="sr-only">clean,</span>
        </span>
      )}
      {r.hints > 0 && (
        <span className="flex items-center gap-0.5">
          <Lightbulb aria-hidden />
          {r.hints}
          <span className="sr-only">{r.hints === 1 ? 'hint' : 'hints'},</span>
        </span>
      )}
      {r.mistakes > 0 && (
        <span className="flex items-center gap-0.5">
          <X aria-hidden />
          {r.mistakes}
          <span className="sr-only">{r.mistakes === 1 ? 'mistake' : 'mistakes'},</span>
        </span>
      )}
      {r.usedNotes && (
        <span className="flex items-center" title="Used notes">
          <Pencil aria-hidden />
          <span className="sr-only">used notes</span>
        </span>
      )}
    </span>
  );
}

function BestTimes({ history }: { history: GameRecord[] }) {
  const best = bestByLevel(history);
  return (
    <Section title="Best times">
      <div className="flex flex-col divide-y rounded-xl border bg-card">
        {LEVELS.map((level) => {
          const r = best[level];
          return (
            <div key={level} className="flex items-center gap-3 p-4">
              <span className={cn('size-2.5 rounded-full', LEVEL_INFO[level].bg)} aria-hidden />
              <span className="flex-1 font-medium">{LEVEL_INFO[level].label}</span>
              {r ? (
                <>
                  <Markers r={r} />
                  <span className="w-14 text-right font-semibold tabular-nums">{formatTime(r.totalMs)}</span>
                </>
              ) : (
                <span className="text-sm text-muted-foreground">not played</span>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function when(ms: number): string {
  const d = new Date(ms);
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === new Date().toDateString()) return `Today, ${time}`;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function Recent({ history }: { history: GameRecord[] }) {
  return (
    <Section title="Recent games">
      <div className="flex flex-col divide-y rounded-xl border bg-card">
        {history.slice(0, RECENT).map((r) => (
          <details key={`${r.puzzleId}-${r.finishedAt}`} className="group">
            <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
              <span className={cn('size-2.5 rounded-full', LEVEL_INFO[r.level].bg)} aria-hidden />
              <span className="flex-1">
                <span className="block text-sm font-medium">
                  {r.daily ? 'Daily · ' : ''}
                  {LEVEL_INFO[r.level].label}
                </span>
                <span className="block text-xs text-muted-foreground">{when(r.finishedAt)}</span>
              </span>
              <Markers r={r} />
              <span className="w-14 text-right font-semibold tabular-nums">{formatTime(r.totalMs)}</span>
              <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <dl className="mx-4 mb-4 grid grid-cols-[1fr_auto] gap-y-1.5 rounded-lg bg-muted/60 p-3 text-sm">
              <dt className="text-muted-foreground">Solve time</dt>
              <dd className="text-right tabular-nums">{formatTime(r.elapsedMs)}</dd>
              {r.hints > 0 && (
                <>
                  <dt className="text-muted-foreground">
                    {r.hints} {r.hints === 1 ? 'hint' : 'hints'}
                    {r.hintTechniques.length > 0 && (
                      <span className="block text-xs">
                        {[...new Set(r.hintTechniques)].map((t) => TECHNIQUE_NAME[t]).join(', ')}
                      </span>
                    )}
                  </dt>
                  <dd className="text-right tabular-nums">{formatPenalty(r.hints * HINT_PENALTY_MS)}</dd>
                </>
              )}
              {r.mistakes > 0 && (
                <>
                  <dt className="text-muted-foreground">
                    {r.mistakes} {r.mistakes === 1 ? 'mistake' : 'mistakes'}
                  </dt>
                  <dd className="text-right tabular-nums">{formatPenalty(r.mistakes * MISTAKE_PENALTY_MS)}</dd>
                </>
              )}
              <dt className="text-muted-foreground">Notes</dt>
              <dd className="text-right">{r.usedNotes ? 'used' : 'not used'}</dd>
              <dt className="border-t pt-1.5 font-semibold">Score</dt>
              <dd className="border-t pt-1.5 text-right font-semibold tabular-nums">
                {computeScore(r.level, r.elapsedMs, r.mistakes, r.hints)} pts
              </dd>
            </dl>
          </details>
        ))}
      </div>
    </Section>
  );
}
