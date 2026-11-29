// Backtracking solver with bitmask candidates and fewest-candidates-first
// cell selection. Used to prove uniqueness and to solve puzzles.
// Grids are 81 digits, 0 = empty.

import { ALL_DIGITS, BOX, COL, ROW } from './geometry';

export type Grid = ArrayLike<number>;

interface SearchState {
  cells: Uint8Array;
  rows: Uint16Array;
  cols: Uint16Array;
  boxes: Uint16Array;
  found: number;
  limit: number;
  first: Uint8Array | null;
}

function init(grid: Grid, limit: number): SearchState | null {
  if (grid.length !== 81) throw new Error('grid must have 81 cells');
  const s: SearchState = {
    cells: Uint8Array.from(grid as ArrayLike<number>),
    rows: new Uint16Array(9),
    cols: new Uint16Array(9),
    boxes: new Uint16Array(9),
    found: 0,
    limit,
    first: null,
  };
  for (let i = 0; i < 81; i++) {
    const d = s.cells[i];
    if (d === 0) continue;
    if (d > 9) return null;
    const bit = 1 << d;
    if ((s.rows[ROW[i]] | s.cols[COL[i]] | s.boxes[BOX[i]]) & bit) return null;
    s.rows[ROW[i]] |= bit;
    s.cols[COL[i]] |= bit;
    s.boxes[BOX[i]] |= bit;
  }
  return s;
}

function search(s: SearchState): void {
  let best = -1;
  let bestMask = 0;
  let bestCount = 10;
  for (let i = 0; i < 81; i++) {
    if (s.cells[i] !== 0) continue;
    const mask = ~(s.rows[ROW[i]] | s.cols[COL[i]] | s.boxes[BOX[i]]) & ALL_DIGITS;
    let n = 0;
    for (let m = mask; m; m &= m - 1) n++;
    if (n < bestCount) {
      best = i;
      bestMask = mask;
      bestCount = n;
      if (n <= 1) break;
    }
  }
  if (best === -1) {
    s.found++;
    if (!s.first) s.first = s.cells.slice();
    return;
  }
  if (bestCount === 0) return;

  const r = ROW[best];
  const c = COL[best];
  const b = BOX[best];
  for (let mask = bestMask; mask; mask &= mask - 1) {
    const bit = mask & -mask;
    s.cells[best] = 31 - Math.clz32(bit);
    s.rows[r] |= bit;
    s.cols[c] |= bit;
    s.boxes[b] |= bit;
    search(s);
    s.rows[r] &= ~bit;
    s.cols[c] &= ~bit;
    s.boxes[b] &= ~bit;
    s.cells[best] = 0;
    if (s.found >= s.limit) return;
  }
}

/** Number of solutions, stopping once `limit` is reached. */
export function countSolutions(grid: Grid, limit = 2): number {
  const s = init(grid, limit);
  if (!s) return 0;
  search(s);
  return s.found;
}

/** A solution, or null if there is none. */
export function solve(grid: Grid): Uint8Array | null {
  const s = init(grid, 1);
  if (!s) return null;
  search(s);
  return s.first;
}
