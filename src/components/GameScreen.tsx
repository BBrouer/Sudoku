import { ChevronLeft, Eraser, Lightbulb, Pause, Pencil, Redo2, Share2, Undo2 } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import type { Hint } from '@/engine';
import { Board } from '@/components/Board';
import { HintBanner, hintCells } from '@/components/HintBanner';
import { NumberPad } from '@/components/NumberPad';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  type GameState,
  applyHint,
  digitCounts,
  enterDigit,
  erase,
  getHint,
  hintsLeft,
  isFilledWrong,
  isWrong,
  recordHint,
  redo,
  tick,
  toggleNote,
  undo,
} from '@/game/state';
import { LEVEL_INFO } from '@/lib/levels';
import { dailyShareText } from '@/lib/share';
import { useSettings } from '@/lib/settings-context';
import { HINT_PENALTY_MS, MISTAKE_PENALTY_MS, scoreBreakdown } from '@/shared/score';
import { cn, formatPenalty, formatTime } from '@/lib/utils';

interface GameScreenProps {
  game: GameState;
  update: (fn: (game: GameState) => GameState) => void;
  onHome: () => void;
  onNewGame: () => void;
  onOpen: (screen: 'settings' | 'help') => void;
  /** Records the win and reports the best time for the level. */
  onComplete: (game: GameState) => Promise<WinInfo>;
  /** Open paused, e.g. when coming back from Settings. */
  startPaused?: boolean;
}

export interface WinInfo {
  best: number | null;
  isNewBest: boolean;
  /** What happened with the scoreboard: sent, saved for later, refused, or not an online game. */
  submission?: 'submitted' | 'queued' | 'rejected' | 'local' | 'signed-out';
  score?: number;
  message?: string;
}

export function GameScreen({ game, update, onHome, onNewGame, onOpen, onComplete, startPaused }: GameScreenProps) {
  const { settings } = useSettings();
  const [selected, setSelected] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [paused, setPaused] = useState(Boolean(startPaused));
  const [hint, setHint] = useState<Hint | null>(null);
  const [win, setWin] = useState<WinInfo | null>(null);
  const level = LEVEL_INFO[game.puzzle.level];
  const running = !paused && !game.completed;

  // Reset per-game UI state when a new puzzle starts (not on first mount).
  const puzzleId = useRef(game.puzzle.id);
  useEffect(() => {
    if (puzzleId.current === game.puzzle.id) return;
    puzzleId.current = game.puzzle.id;
    setSelected(null);
    setHint(null);
    setWin(null);
    setPaused(false);
  }, [game.puzzle.id]);

  // Timer: counts real elapsed time while the game is running and visible.
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const id = setInterval(() => {
      // Work out the delta here: React may run the updater later, after
      // `last` has moved on, which would count the second as zero.
      const now = performance.now();
      const delta = now - last;
      last = now;
      update((g) => tick(g, delta));
    }, 1000);
    return () => clearInterval(id);
  }, [running, update]);

  useEffect(() => {
    const onVisibility = () => document.hidden && setPaused(true);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Record the result once when the puzzle is solved.
  const recorded = useRef<string | null>(null);
  useEffect(() => {
    if (!game.completed || recorded.current === game.puzzle.id) return;
    recorded.current = game.puzzle.id;
    setHint(null);
    void onComplete(game).then(setWin);
  }, [game, onComplete]);

  const act = useCallback(
    (fn: (g: GameState) => GameState) => {
      setHint(null);
      update(fn);
    },
    [update],
  );

  const place = useCallback(
    (cell: number, digit: number, asNote: boolean) => {
      if (asNote) {
        act((g) => toggleNote(g, cell, digit));
        return;
      }
      act((g) => {
        const next = enterDigit(g, cell, digit, settings.autoRemoveNotes);
        if (next !== g && isWrong(next, cell) && settings.haptics && settings.mistakeChecking === 'instant') {
          navigator.vibrate?.(80);
        }
        return next;
      });
    },
    [act, settings.autoRemoveNotes, settings.haptics, settings.mistakeChecking],
  );

  const onDigit = useCallback(
    (digit: number) => {
      if (selected !== null) place(selected, digit, notesMode);
    },
    [notesMode, place, selected],
  );

  const onErase = useCallback(() => {
    if (selected !== null) act((g) => erase(g, selected));
  }, [act, selected]);

  const showHint = useCallback(() => {
    if (game.completed || hintsLeft(game) <= 0) return;
    const h = getHint(game);
    if (h.kind === 'solved') return;
    update((g) => recordHint(g, h));
    setHint(h);
    if (h.kind === 'mistake' || h.kind === 'reveal') setSelected(h.cell);
    else if (h.step.placements.length) setSelected(h.step.placements[0].cell);
  }, [game, update]);

  const applyCurrentHint = useCallback(() => {
    if (!hint) return;
    update((g) => applyHint(g, hint));
    setHint(null);
  }, [hint, update]);

  // Keyboard play for desktop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || document.querySelector('[role="dialog"]')) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'z') {
        e.preventDefault();
        act(e.shiftKey ? redo : undo);
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        act(redo);
        return;
      }
      if (mod || e.altKey) return;

      const arrows: Record<string, [number, number]> = {
        arrowup: [-1, 0],
        arrowdown: [1, 0],
        arrowleft: [0, -1],
        arrowright: [0, 1],
      };
      const digit = /^Digit([1-9])$|^Numpad([1-9])$/.exec(e.code);
      if (arrows[key]) {
        e.preventDefault();
        const [dr, dc] = arrows[key];
        setSelected((s) => {
          if (s === null) return 40;
          const r = (Math.floor(s / 9) + dr + 9) % 9;
          const c = ((s % 9) + dc + 9) % 9;
          return r * 9 + c;
        });
      } else if (digit && selected !== null) {
        place(selected, Number(digit[1] ?? digit[2]), notesMode !== e.shiftKey);
      } else if (key === 'backspace' || key === 'delete' || key === '0') {
        onErase();
      } else if (key === 'n') {
        setNotesMode((n) => !n);
      } else if (key === 'h') {
        showHint();
      } else if (key === 'p' || key === 'escape') {
        if (!game.completed) setPaused(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act, game.completed, notesMode, onErase, place, selected, showHint]);

  const counts = digitCounts(game);
  const left = hintsLeft(game);
  // Penalties shown during play; with mistake checking off, mistakes stay hidden until the end.
  const penaltyMs =
    game.hintsUsed * HINT_PENALTY_MS + (settings.mistakeChecking === 'instant' ? game.mistakes * MISTAKE_PENALTY_MS : 0);
  const breakdown = scoreBreakdown(game.puzzle.level, game.elapsedMs, game.mistakes, game.hintsUsed);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-3 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between">
        <Button variant="ghost" size="icon" aria-label="Home" onClick={onHome}>
          <ChevronLeft className="size-6" />
        </Button>
        <div className="flex flex-col items-center">
          <h1 className={cn('text-sm font-semibold', level.text)}>
            {game.daily ? 'Daily · ' : ''}
            {level.label}
          </h1>
          {settings.showTimer && (
            <span className="flex items-baseline gap-1.5">
              <span className="text-lg tabular-nums" role="timer" aria-label={`Time ${formatTime(game.elapsedMs)}`}>
                {formatTime(game.elapsedMs)}
              </span>
              {penaltyMs > 0 && (
                <span className="text-xs text-destructive tabular-nums" aria-label={`Penalty ${formatPenalty(penaltyMs)}`}>
                  {formatPenalty(penaltyMs)}
                </span>
              )}
            </span>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Pause"
          disabled={game.completed}
          onClick={() => setPaused(true)}
        >
          <Pause className="size-6" />
        </Button>
      </header>

      <div className="flex justify-between px-1 text-xs text-muted-foreground">
        <span>{settings.mistakeChecking === 'instant' ? `Mistakes: ${game.mistakes}` : ''}</span>
        <span>Hints: {Number.isFinite(left) ? `${left} left` : 'unlimited'}</span>
      </div>

      {/* The board shrinks on short screens so the controls always fit without scrolling. */}
      <div className="mx-auto w-full max-w-[max(13rem,calc(100dvh-22rem))]">
        <Board
          game={game}
          selected={selected}
          hintCells={hintCells(hint)}
          hidden={paused && !game.completed}
          onSelect={setSelected}
        />
      </div>

      <div className="min-h-[4.25rem]">
        {hint && <HintBanner hint={hint} onApply={applyCurrentHint} onDismiss={() => setHint(null)} />}
        {!hint && isFilledWrong(game) && (
          <p role="status" className="rounded-lg border bg-card p-3 text-center text-sm">
            Not quite: some numbers are wrong. A hint will point one out.
          </p>
        )}
        {game.completed && !win && <p className="text-center text-sm text-muted-foreground">Solved!</p>}
      </div>

      <div className="mt-auto flex flex-col gap-3">
        <div className="grid grid-cols-5 gap-1">
          <Tool label="Undo" disabled={!game.undo.length || game.completed} onClick={() => act(undo)}>
            <Undo2 />
          </Tool>
          <Tool label="Redo" disabled={!game.redo.length || game.completed} onClick={() => act(redo)}>
            <Redo2 />
          </Tool>
          <Tool label="Erase" disabled={game.completed} onClick={onErase}>
            <Eraser />
          </Tool>
          <Tool
            label={notesMode ? 'Notes on' : 'Notes'}
            active={notesMode}
            disabled={game.completed}
            onClick={() => setNotesMode((n) => !n)}
          >
            <Pencil />
          </Tool>
          <Tool label="Hint" disabled={game.completed || left <= 0} onClick={showHint}>
            <Lightbulb />
          </Tool>
        </div>
        <NumberPad counts={counts} notesMode={notesMode} disabled={game.completed} onDigit={onDigit} />
      </div>

      <Dialog open={paused && !game.completed} onOpenChange={(open) => !open && setPaused(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Paused</DialogTitle>
            <DialogDescription>
              {level.label} · {formatTime(game.elapsedMs)}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button size="lg" onClick={() => setPaused(false)}>
              Resume
            </Button>
            <Button size="lg" variant="outline" onClick={onNewGame}>
              New game
            </Button>
            <div className="grid grid-cols-3 gap-2">
              <Button variant="ghost" onClick={() => onOpen('settings')}>
                Settings
              </Button>
              <Button variant="ghost" onClick={() => onOpen('help')}>
                Help
              </Button>
              <Button variant="ghost" onClick={onHome}>
                Home
              </Button>
            </div>
          </DialogFooter>
          <p className="text-center text-[10px] text-muted-foreground">Puzzle {game.puzzle.id}</p>
        </DialogContent>
      </Dialog>

      <Dialog open={win !== null} onOpenChange={(open) => !open && setWin(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Solved!</DialogTitle>
            <DialogDescription>
              {level.label} puzzle{win?.isNewBest ? ' · New best time!' : ''}
            </DialogDescription>
          </DialogHeader>
          <Breakdown
            label="Time"
            rows={[
              ['Solve time', formatTime(breakdown.elapsedMs)],
              ...(breakdown.hints
                ? [[`${breakdown.hints} ${breakdown.hints === 1 ? 'hint' : 'hints'} × 30 s`, formatPenalty(breakdown.hintPenaltyMs)] as const]
                : []),
              ...(breakdown.mistakes
                ? [
                    [
                      `${breakdown.mistakes} ${breakdown.mistakes === 1 ? 'mistake' : 'mistakes'} × 10 s`,
                      formatPenalty(breakdown.mistakePenaltyMs),
                    ] as const,
                  ]
                : []),
            ]}
            total={['Total time', formatTime(breakdown.totalMs)]}
            footer={['Best time', win?.best != null ? formatTime(win.best) : '–']}
          />
          <Breakdown
            label="Score"
            rows={[
              [`${level.label} base`, String(breakdown.base)],
              [`Speed (par ${formatTime(breakdown.parMs)})`, `× ${breakdown.speed.toFixed(2)}`],
            ]}
            total={['Score', `${win?.score ?? breakdown.score} pts`]}
          />
          {win?.submission && win.submission !== 'signed-out' && (
            <p className="text-center text-xs text-muted-foreground">
              {
                {
                  submitted: 'Your result is on your groups’ scoreboards.',
                  queued: 'You’re offline. Your result will be sent to your groups when you’re back online.',
                  rejected: `Your result wasn’t accepted for the scoreboard: ${win.message}`,
                  local: 'This game started offline, so it isn’t on the scoreboard.',
                }[win.submission]
              }
            </p>
          )}
          <DialogFooter>
            {game.daily && <ShareButton game={game} />}
            {!game.daily && (
              <Button size="lg" onClick={onNewGame}>
                New {level.label} game
              </Button>
            )}
            <Button size="lg" variant="outline" onClick={onHome}>
              Home
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function ShareButton({ game }: { game: GameState }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const text = dailyShareText(
      game.daily!,
      game.puzzle.level,
      game.elapsedMs,
      game.mistakes,
      game.hintsUsed,
      location.origin,
    );
    try {
      if (navigator.share) {
        await navigator.share({ text });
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
    <Button size="lg" onClick={() => void share()}>
      <Share2 />
      {copied ? 'Copied' : 'Share result'}
    </Button>
  );
}

function Breakdown({
  label,
  rows,
  total,
  footer,
}: {
  label: string;
  rows: readonly (readonly [string, string])[];
  total: readonly [string, string];
  footer?: readonly [string, string];
}) {
  return (
    <dl aria-label={label} className="grid grid-cols-[1fr_auto] gap-y-1.5 rounded-lg bg-muted/60 p-3 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="text-right tabular-nums">{v}</dd>
        </div>
      ))}
      <dt className="border-t pt-1.5 font-semibold">{total[0]}</dt>
      <dd className="border-t pt-1.5 text-right font-semibold tabular-nums">{total[1]}</dd>
      {footer && (
        <>
          <dt className="text-muted-foreground">{footer[0]}</dt>
          <dd className="text-right tabular-nums text-muted-foreground">{footer[1]}</dd>
        </>
      )}
    </dl>
  );
}

function Tool({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex h-14 flex-col items-center justify-center gap-1 rounded-lg text-xs text-muted-foreground transition-colors hover:bg-accent disabled:opacity-40 [&_svg]:size-5',
        active && 'bg-cell-selected text-foreground',
      )}
    >
      {children}
      {label}
    </button>
  );
}
