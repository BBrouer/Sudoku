import { memo } from 'react';
import { BOX, COL, ROW } from '@/engine/geometry';
import { type GameState, isGiven, isWrong } from '@/game/state';
import { cn } from '@/lib/utils';

interface BoardProps {
  game: GameState;
  selected: number | null;
  hintCells: readonly number[];
  hidden: boolean;
  onSelect: (cell: number) => void;
}

export const Board = memo(function Board({ game, selected, hintCells, hidden, onSelect }: BoardProps) {
  const selectedDigit = selected !== null ? game.values[selected] : 0;
  const hint = new Set(hintCells);

  return (
    <div
      role="grid"
      aria-label="Sudoku board"
      className="grid aspect-square w-full grid-cols-9 overflow-hidden rounded-lg border-2 border-grid-box bg-card select-none"
    >
      {game.values.map((value, i) => {
        const r = ROW[i];
        const c = COL[i];
        const given = isGiven(game, i);
        const wrong = isWrong(game, i);
        const isSelected = i === selected;
        const peer =
          selected !== null && (ROW[selected] === r || COL[selected] === c || BOX[selected] === BOX[i]);
        const same = selectedDigit !== 0 && value === selectedDigit;
        const notes = game.notes[i];

        return (
          <button
            key={i}
            type="button"
            role="gridcell"
            aria-selected={isSelected}
            aria-label={`Row ${r + 1}, column ${c + 1}, ${
              value ? `${value}${given ? ', given' : ''}${wrong ? ', wrong' : ''}` : 'empty'
            }`}
            onClick={() => onSelect(i)}
            className={cn(
              'relative flex items-center justify-center border-grid-line outline-none',
              c < 8 && (c % 3 === 2 ? 'border-r-2 border-r-grid-box' : 'border-r'),
              r < 8 && (r % 3 === 2 ? 'border-b-2 border-b-grid-box' : 'border-b'),
              hint.has(i)
                ? 'bg-cell-hint'
                : isSelected
                  ? 'bg-cell-selected'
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
              <span className="grid size-full grid-cols-3 grid-rows-3 p-px">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                  <span
                    key={d}
                    className={cn(
                      'flex items-center justify-center text-[min(2.4vw,0.7rem)] leading-none text-muted-foreground tabular-nums',
                      d === selectedDigit && 'font-bold text-entry',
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
  );
});
