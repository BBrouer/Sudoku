import { cn } from '@/lib/utils';

interface NumberPadProps {
  counts: number[];
  notesMode: boolean;
  disabled: boolean;
  onDigit: (digit: number) => void;
}

export function NumberPad({ counts, notesMode, disabled, onDigit }: NumberPadProps) {
  return (
    <div className="grid grid-cols-9 gap-1">
      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
        const left = 9 - counts[d];
        return (
          <button
            key={d}
            type="button"
            disabled={disabled || left <= 0}
            onClick={() => onDigit(d)}
            className={cn(
              'flex h-16 flex-col items-center justify-center rounded-lg bg-secondary text-secondary-foreground transition-colors active:bg-cell-selected disabled:opacity-30',
              notesMode && 'text-entry',
            )}
          >
            <span className={cn('leading-none tabular-nums', notesMode ? 'text-xl' : 'text-2xl font-medium')}>
              {d}
            </span>
            <span className="mt-1 text-[10px] leading-none text-muted-foreground tabular-nums" aria-hidden>
              {left}
            </span>
            <span className="sr-only">, {left} left</span>
          </button>
        );
      })}
    </div>
  );
}
