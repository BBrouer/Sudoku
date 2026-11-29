import { BarChart3, CalendarDays, Check, ChevronRight, CircleHelp, Play, Settings, Users } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { LEVELS, type Level } from '@/engine';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { GameState } from '@/game/state';
import { ONLINE } from '@/lib/features';
import { LEVEL_INFO } from '@/lib/levels';
import { cn, formatTime } from '@/lib/utils';

interface HomeScreenProps {
  saved: GameState | null;
  onContinue: () => void;
  onNewGame: (level: Level) => void;
  onOpen: (screen: 'stats' | 'settings' | 'help' | 'account') => void;
  /** Null when signed out. */
  daily: { finished: Level[]; busy: boolean; error: string | null } | null;
  onDaily: (level: Level) => void;
}

export function HomeScreen({ saved, onContinue, onNewGame, onOpen, daily, onDaily }: HomeScreenProps) {
  const [confirmLevel, setConfirmLevel] = useState<Level | null>(null);
  const inProgress = saved && !saved.completed ? saved : null;

  const start = (level: Level) => {
    if (inProgress && inProgress.undo.length > 0) setConfirmLevel(level);
    else onNewGame(level);
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <header className="flex flex-col items-center gap-2">
        <Logo />
        <h1 className="text-3xl font-bold tracking-tight">Sudoku</h1>
      </header>

      {inProgress && (
        <button
          type="button"
          onClick={onContinue}
          className="flex items-center gap-4 rounded-xl bg-primary p-4 text-left text-primary-foreground shadow-sm transition-opacity active:opacity-90"
        >
          <span className="flex size-10 items-center justify-center rounded-full bg-primary-foreground/15">
            <Play className="size-5" />
          </span>
          <span className="flex-1">
            <span className="block font-semibold">Continue</span>
            <span className="block text-sm opacity-75">
              {inProgress.daily ? 'Daily · ' : ''}
              {LEVEL_INFO[inProgress.puzzle.level].label} · {formatTime(inProgress.elapsedMs)}
            </span>
          </span>
          <ChevronRight className="size-5 opacity-60" />
        </button>
      )}

      <section className="flex flex-col gap-2 rounded-xl border bg-card p-4 shadow-xs">
        <h2 className="flex items-center gap-2 font-semibold">
          <CalendarDays className="size-4" aria-hidden />
          Daily puzzle
        </h2>
        {daily ? (
          <>
            <p className="text-sm text-muted-foreground">
              {ONLINE
                ? 'Same puzzle for everyone today. Compare times in your groups.'
                : 'Same puzzle for everyone today, even offline. Share your time to compare.'}
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {LEVELS.map((level) => {
                const done = daily.finished.includes(level);
                return (
                  <button
                    key={level}
                    type="button"
                    disabled={done || daily.busy}
                    onClick={() => onDaily(level)}
                    aria-label={`Daily ${LEVEL_INFO[level].label}${done ? ', done' : ''}`}
                    className="flex h-12 flex-col items-center justify-center gap-0.5 rounded-lg bg-secondary text-xs font-medium transition-colors active:bg-accent disabled:opacity-60"
                  >
                    <span className={cn('size-2 rounded-full', LEVEL_INFO[level].bg)} aria-hidden />
                    {done ? <Check className="size-3.5" aria-hidden /> : LEVEL_INFO[level].label}
                  </button>
                );
              })}
            </div>
            {daily.error && (
              <p role="alert" className="text-xs text-destructive">
                {daily.error}
              </p>
            )}
          </>
        ) : (
          <div className="flex items-center gap-3">
            <p className="flex-1 text-sm text-muted-foreground">Sign in to play the daily puzzle with your groups.</p>
            <Button variant="outline" onClick={() => onOpen('account')}>
              Sign in
            </Button>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="px-1 text-sm font-medium text-muted-foreground">New game</h2>
        {LEVELS.map((level) => {
          const info = LEVEL_INFO[level];
          return (
            <button
              key={level}
              type="button"
              onClick={() => start(level)}
              className="flex items-center gap-4 rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:bg-accent active:bg-accent"
            >
              <span className={cn('size-3 rounded-full', info.bg)} aria-hidden />
              <span className="flex-1">
                <span className="block font-semibold">{info.label}</span>
                <span className="block text-sm text-muted-foreground">{info.blurb}</span>
              </span>
              <ChevronRight className="size-5 text-muted-foreground" />
            </button>
          );
        })}
      </section>

      <nav className={cn('mt-auto grid gap-1', ONLINE ? 'grid-cols-4' : 'grid-cols-3')} aria-label="More">
        {ONLINE && (
          <NavButton label="Groups" onClick={() => onOpen('account')}>
            <Users />
          </NavButton>
        )}
        <NavButton label="Statistics" onClick={() => onOpen('stats')}>
          <BarChart3 />
        </NavButton>
        <NavButton label="Settings" onClick={() => onOpen('settings')}>
          <Settings />
        </NavButton>
        <NavButton label="How to play" onClick={() => onOpen('help')}>
          <CircleHelp />
        </NavButton>
      </nav>

      <p className="text-center text-xs text-muted-foreground">
        Works offline. Add it to your home screen to play like an app.
      </p>

      <Dialog open={confirmLevel !== null} onOpenChange={(open) => !open && setConfirmLevel(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Start a new game?</DialogTitle>
            <DialogDescription>Your current game will be lost.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              size="lg"
              onClick={() => {
                if (confirmLevel) onNewGame(confirmLevel);
                setConfirmLevel(null);
              }}
            >
              New {confirmLevel ? LEVEL_INFO[confirmLevel].label : ''} game
            </Button>
            <Button size="lg" variant="outline" onClick={() => setConfirmLevel(null)}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function NavButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 rounded-xl py-3 text-xs text-muted-foreground transition-colors hover:bg-accent active:bg-accent [&_svg]:size-5"
    >
      {children}
      {label}
    </button>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 48 48" className="size-14" aria-hidden>
      <rect x="2" y="2" width="44" height="44" rx="10" className="fill-primary" />
      {[0, 1, 2].flatMap((r) =>
        [0, 1, 2].map((c) => (
          <rect
            key={`${r}${c}`}
            x={9 + c * 10.5}
            y={9 + r * 10.5}
            width="9"
            height="9"
            rx="2"
            className={(r + c) % 2 ? 'fill-primary-foreground/35' : 'fill-primary-foreground'}
          />
        )),
      )}
    </svg>
  );
}
