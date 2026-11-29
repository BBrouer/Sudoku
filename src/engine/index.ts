export * from './types';
export { countSolutions, solve, type Grid } from './solver';
export { createRng, type Rng } from './rng';
export {
  LogicBoard,
  TECHNIQUE_LEVEL,
  grade,
  logicSolve,
  nextStep,
  type CellDigit,
  type LogicResult,
  type Step,
  type Technique,
} from './logic';
export { completeGrid, generate } from './generator';
export { findHint, type Hint } from './hint';
export { cellName } from './geometry';

/** Parses an 81-char puzzle string ('0' or '.' = empty). */
export function parseGrid(s: string): Uint8Array {
  if (s.length !== 81) throw new Error('grid string must have 81 characters');
  return Uint8Array.from(s, (ch) => (ch === '.' ? 0 : Number(ch)));
}
