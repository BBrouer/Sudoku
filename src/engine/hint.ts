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
 * The hint for the player's current grid (givens + entries). Candidates are
 * recomputed from the placed digits, so the player's own notes don't matter.
 */
export function findHint(current: Grid, solution: Grid): Hint {
  for (let i = 0; i < 81; i++) {
    if (current[i] !== 0 && current[i] !== solution[i]) return { kind: 'mistake', cell: i };
  }
  const board = LogicBoard.fromGrid(current);
  if (board.isSolved()) return { kind: 'solved' };
  const step = nextStep(board);
  if (step) return { kind: 'step', step };
  const cell = Array.from({ length: 81 }, (_, i) => i).find((i) => current[i] === 0)!;
  return { kind: 'reveal', cell, digit: solution[cell] };
}
