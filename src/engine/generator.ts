// Puzzle generator: shuffle a valid complete grid, remove 180°-symmetric pairs
// of cells while the puzzle stays unique and no harder than the target level,
// and accept it once it lands in the level's given range at exactly that level.

import { grade } from './logic';
import { type Rng, createRng } from './rng';
import { countSolutions } from './solver';
import { ENGINE_VERSION, GIVEN_RANGE, type Level, type Puzzle, levelRank } from './types';

/** A random valid complete grid: a base pattern shuffled by validity-preserving permutations. */
export function completeGrid(rng: Rng): Uint8Array {
  const digits = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const expand = (groups: number[]) =>
    groups.flatMap((g) => rng.shuffle([0, 1, 2]).map((k) => g * 3 + k));
  const rows = expand(rng.shuffle([0, 1, 2]));
  const cols = expand(rng.shuffle([0, 1, 2]));

  const grid = new Uint8Array(81);
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const pr = rows[r];
      const pc = cols[c];
      grid[r * 9 + c] = digits[(3 * (pr % 3) + Math.floor(pr / 3) + pc) % 9];
    }
  }
  // Transposing half the time adds variety the row/column shuffles can't reach.
  if (rng.int(2)) {
    const t = new Uint8Array(81);
    for (let i = 0; i < 81; i++) t[(i % 9) * 9 + Math.floor(i / 9)] = grid[i];
    return t;
  }
  return grid;
}

const toString = (grid: ArrayLike<number>) => Array.from(grid).join('');

function attempt(level: Level, rng: Rng): { givens: Uint8Array; solution: Uint8Array } | null {
  const [min, max] = GIVEN_RANGE[level];
  const target = rng.range(min, max);
  const solution = completeGrid(rng);
  const grid = solution.slice();
  let givens = 81;
  let fallback: Uint8Array | null = null;

  for (const i of rng.shuffle([...Array(41).keys()])) {
    if (givens <= min) break;
    const j = 80 - i;
    const removed = i === j ? 1 : 2;
    if (givens - removed < min) continue;
    const [a, b] = [grid[i], grid[j]];
    grid[i] = 0;
    grid[j] = 0;
    const g = countSolutions(grid) === 1 ? grade(grid) : null;
    if (g === null || levelRank(g) > levelRank(level)) {
      grid[i] = a;
      grid[j] = b;
      continue;
    }
    givens -= removed;
    if (g === level && givens <= max) {
      if (givens <= target) return { givens: grid, solution };
      fallback = grid.slice();
    }
  }
  return fallback ? { givens: fallback, solution } : null;
}

/**
 * Generates a puzzle for `level`, deterministic in (ENGINE_VERSION, level, seed).
 * Returns null if `maxAttempts` grids all fail to produce one.
 */
export function generate(level: Level, seed: number, maxAttempts = 5000): Puzzle | null {
  const rng = createRng(seed);
  for (let n = 0; n < maxAttempts; n++) {
    const result = attempt(level, rng);
    if (result) {
      return {
        id: `${ENGINE_VERSION}-${level}-${seed >>> 0}`,
        engineVersion: ENGINE_VERSION,
        level,
        seed: seed >>> 0,
        givens: toString(result.givens),
        solution: toString(result.solution),
      };
    }
  }
  return null;
}
