// Board geometry. Cells are indexed 0..80, row-major. Digit d is bit (1 << d)
// in a candidate mask, so bit 0 is unused.

export const ALL_DIGITS = 0b11_1111_1110;

export const ROW: readonly number[] = Array.from({ length: 81 }, (_, i) => Math.floor(i / 9));
export const COL: readonly number[] = Array.from({ length: 81 }, (_, i) => i % 9);
export const BOX: readonly number[] = Array.from(
  { length: 81 },
  (_, i) => Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3),
);

export const ROWS: readonly (readonly number[])[] = Array.from({ length: 9 }, (_, r) =>
  Array.from({ length: 9 }, (_, c) => r * 9 + c),
);
export const COLS: readonly (readonly number[])[] = Array.from({ length: 9 }, (_, c) =>
  Array.from({ length: 9 }, (_, r) => r * 9 + c),
);
export const BOXES: readonly (readonly number[])[] = Array.from({ length: 9 }, (_, b) =>
  Array.from({ length: 81 }, (_, i) => i).filter((i) => BOX[i] === b),
);

/** All 27 units: rows 0-8, columns 9-17, boxes 18-26. */
export const UNITS: readonly (readonly number[])[] = [...ROWS, ...COLS, ...BOXES];

/** The 20 cells sharing a row, column or box with each cell. */
export const PEERS: readonly (readonly number[])[] = Array.from({ length: 81 }, (_, i) =>
  Array.from({ length: 81 }, (_, j) => j).filter(
    (j) => j !== i && (ROW[j] === ROW[i] || COL[j] === COL[i] || BOX[j] === BOX[i]),
  ),
);

const PEER_SET: readonly ReadonlySet<number>[] = PEERS.map((p) => new Set(p));

export function sees(a: number, b: number): boolean {
  return PEER_SET[a].has(b);
}

export function popcount(mask: number): number {
  let n = 0;
  while (mask) {
    mask &= mask - 1;
    n++;
  }
  return n;
}

/** Digits present in a mask, ascending. */
export function digitsOf(mask: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) if (mask & (1 << d)) out.push(d);
  return out;
}

/** "r4c7" style label, 1-based, used in hint text. */
export function cellName(i: number): string {
  return `r${ROW[i] + 1}c${COL[i] + 1}`;
}
