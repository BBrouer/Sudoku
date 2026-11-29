import { memo, useEffect, useRef } from 'react';
import { BOX, COL, ROW } from '@/engine/geometry';
import { type GameState, clashingNotes, conflicts, isGiven, isWrong } from '@/game/state';
import { useSettings } from '@/lib/settings-context';
import { cn } from '@/lib/utils';

interface BoardProps {
  game: GameState;
  selected: number | null;
  hintCells: readonly number[];
  hidden: boolean;
  onSelect: (cell: number) => void;
}

export const Board = memo(function Board({ game, selected, hintCells, hidden, onSelect }: BoardProps) {
  const { settings } = useSettings();
  const selectedDigit = selected !== null ? game.values[selected] : 0;
  const hint = new Set(hintCells);
  const dupes = settings.highlightConflicts ? conflicts(game) : new Set<number>();
  const checkAnswers = settings.mistakeChecking === 'instant';

  // Roving focus: one cell is tabbable, and focus follows the selection while
  // the board has focus (arrow keys move the selection).
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const focusIndex = selected ?? 0;
  useEffect(() => {
    if (selected !== null && cells.current.some((c) => c === document.activeElement)) {
      cells.current[selected]?.focus();
    }
  }, [selected]);

  return (
    <div
      role="grid"
      aria-label="Sudoku board"
      className="grid aspect-square w-full grid-cols-9 overflow-hidden rounded-lg border-2 border-grid-box bg-card select-none"
    >
      {Array.from({ length: 9 }, (_, row) => (
        <div key={row} role="row" className="contents">
          {game.values.slice(row * 9, row * 9 + 9).map((value, k) => {
        const i = row * 9 + k;
        const r = ROW[i];
        const c = COL[i];
        const given = isGiven(game, i);
        const wrong = checkAnswers && isWrong(game, i);
        const dupe = dupes.has(i);
        const isSelected = i === selected;
        const peer =
          settings.highlightPeers &&
          selected !== null &&
          (ROW[selected] === r || COL[selected] === c || BOX[selected] === BOX[i]);
        const same = settings.highlightSameDigit && selectedDigit !== 0 && value === selectedDigit;
        const notes = game.notes[i];
        const noteDigits = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => notes & (1 << d));
        // Notes for a digit already placed in the row, column or box (part of the Duplicates setting).
        const clash = settings.highlightConflicts && notes ? clashingNotes(game, i) : 0;
        const clashDigits = noteDigits.filter((d) => clash & (1 << d));

        return (
          <button
            key={i}
            ref={(el) => {
              cells.current[i] = el;
            }}
            type="button"
            role="gridcell"
            tabIndex={i === focusIndex ? 0 : -1}
            aria-selected={isSelected}
            aria-label={`Row ${r + 1}, column ${c + 1}, ${
              value
                ? `${value}${given ? ', given' : ''}${wrong ? ', wrong' : ''}${dupe ? ', duplicate' : ''}`
                : noteDigits.length
                  ? `empty, notes ${noteDigits.join(' ')}${clashDigits.length ? ` (${clashDigits.join(' ')} ${clashDigits.length === 1 ? 'clashes' : 'clash'})` : ''}`
                  : 'empty'
            }`}
            onClick={() => onSelect(i)}
            className={cn(
              'relative flex items-center justify-center border-grid-line outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-entry focus-visible:ring-inset',
              c < 8 && (c % 3 === 2 ? 'border-r-2 border-r-grid-box' : 'border-r'),
              r < 8 && (r % 3 === 2 ? 'border-b-2 border-b-grid-box' : 'border-b'),
              hint.has(i)
                ? 'bg-cell-hint'
                : isSelected
                  ? 'bg-cell-selected'
                  : dupe && !hidden
                    ? 'bg-destructive/15'
                    : same
                      ? 'bg-cell-same'
                      : peer
                        ? 'bg-cell-peer'
                        : 'bg-card',
            )}
          >
            {hidden ? null : value ? (
              <span
                className={cn(
                  'text-[min(6.5vw,4.5dvh,1.9rem)] leading-none tabular-nums',
                  given ? 'font-semibold text-foreground' : 'font-medium text-entry',
                  wrong && 'text-destructive',
                )}
              >
                {value}
              </span>
            ) : notes ? (
              <span className="grid size-full grid-cols-3 grid-rows-3 p-px" aria-hidden>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                  <span
                    key={d}
                    className={cn(
                      'flex items-center justify-center text-[min(2.4vw,1.6dvh,0.7rem)] leading-none text-muted-foreground tabular-nums',
                      settings.highlightSameDigit && d === selectedDigit && 'font-bold text-entry',
                      clash & (1 << d) && 'font-semibold text-destructive',
                    )}
                  >
                    {notes & (1 << d) ? d : ''}
                  </span>
                ))}
              </span>
            ) : null}
          </button>
        );
          })}
        </div>
      ))}
    </div>
  );
});
