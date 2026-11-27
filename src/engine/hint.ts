import { LogicBoard, type Step, nextStep } from './logic';
import type { Grid } from './solver';

export type Hint =
  | { kind: 'solved' }
  /** A player entry that doesn't match the solution. */
  | { kind: 'mistake'; cell: number }
  /** The next logical step from the current position. */
  | { kind: 'step'; step: Step }
  /** No supported technique applies; reveal a cell instead. */
  | { kind: 'reveal'; cell: number; digit: number };

/**
 * The hint for the player's current grid (givens + entries). Candidates come
 * from the placed digits, narrowed by the player's notes where those still
 * contain the solution digit (so deductions stay sound and earlier
 * elimination hints aren't repeated). Notes missing the answer are ignored.
 */
export function findHint(current: Grid, solution: Grid, notes?: ArrayLike<number>): Hint {
  for (let i = 0; i < 81; i++) {
    if (current[i] !== 0 && current[i] !== solution[i]) return { kind: 'mistake', cell: i };
  }
  const board = LogicBoard.fromGrid(current);
  if (board.isSolved()) return { kind: 'solved' };
  if (notes) {
    for (let i = 0; i < 81; i++) {
      if (current[i] === 0 && notes[i] & (1 << solution[i])) board.cands[i] &= notes[i];
    }
  }
  const step = nextStep(board);
  if (step) return { kind: 'step', step };
  const cell = Array.from({ length: 81 }, (_, i) => i).find((i) => current[i] === 0)!;
  return { kind: 'reveal', cell, digit: solution[cell] };
}
