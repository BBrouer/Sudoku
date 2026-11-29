// Human-style logic solver. Applies techniques in increasing difficulty, always
// taking the easiest available step. The steps it records grade a puzzle's
// difficulty (the hardest technique needed) and double as hints.

import {
  ALL_DIGITS,
  BOX,
  BOXES,
  COL,
  COLS,
  PEERS,
  ROW,
  ROWS,
  UNITS,
  cellName,
  digitsOf,
  popcount,
  sees,
} from './geometry';
import type { Grid } from './solver';
import { type Level, levelRank } from './types';

export type Technique =
  | 'nakedSingle'
  | 'hiddenSingle'
  | 'pointing'
  | 'boxLine'
  | 'nakedPair'
  | 'hiddenPair'
  | 'nakedTriple'
  | 'hiddenTriple'
  | 'xWing'
  | 'swordfish'
  | 'xyWing'
  | 'simpleColouring';

export const TECHNIQUE_LEVEL: Record<Technique, Level> = {
  nakedSingle: 'novice',
  hiddenSingle: 'novice',
  pointing: 'normal',
  boxLine: 'normal',
  nakedPair: 'normal',
  hiddenPair: 'normal',
  nakedTriple: 'experienced',
  hiddenTriple: 'experienced',
  xWing: 'experienced',
  swordfish: 'hard',
  xyWing: 'hard',
  simpleColouring: 'hard',
};

export interface CellDigit {
  cell: number;
  digit: number;
}

export interface Step {
  technique: Technique;
  placements: CellDigit[];
  eliminations: CellDigit[];
  /** Cells forming the pattern, for highlighting. */
  cells: number[];
  description: string;
}

export class LogicBoard {
  readonly values: Uint8Array;
  readonly cands: Uint16Array;

  private constructor(values: Uint8Array, cands: Uint16Array) {
    this.values = values;
    this.cands = cands;
  }

  /** Builds a board with every candidate not ruled out by placed digits. */
  static fromGrid(grid: Grid): LogicBoard {
    const b = new LogicBoard(new Uint8Array(81), new Uint16Array(81).fill(ALL_DIGITS));
    for (let i = 0; i < 81; i++) if (grid[i]) b.place(i, grid[i]);
    return b;
  }

  place(cell: number, digit: number): void {
    this.values[cell] = digit;
    this.cands[cell] = 0;
    const bit = 1 << digit;
    for (const p of PEERS[cell]) this.cands[p] &= ~bit;
  }

  apply(step: Step): void {
    for (const { cell, digit } of step.placements) this.place(cell, digit);
    for (const { cell, digit } of step.eliminations) this.cands[cell] &= ~(1 << digit);
  }

  isSolved(): boolean {
    return this.values.every((v) => v !== 0);
  }

  has(cell: number, digit: number): boolean {
    return (this.cands[cell] & (1 << digit)) !== 0;
  }
}

function unitName(u: number): string {
  if (u < 9) return `row ${u + 1}`;
  if (u < 18) return `column ${u - 8}`;
  return `box ${u - 17}`;
}

function combinations<T>(items: readonly T[], k: number): T[][] {
  const out: T[][] = [];
  const pick = (start: number, acc: T[]) => {
    if (acc.length === k) {
      out.push(acc.slice());
      return;
    }
    for (let i = start; i < items.length; i++) {
      acc.push(items[i]);
      pick(i + 1, acc);
      acc.pop();
    }
  };
  pick(0, []);
  return out;
}

const cellList = (cells: readonly number[]) => cells.map(cellName).join(', ');

// --- Singles ---------------------------------------------------------------

function nakedSingle(b: LogicBoard): Step | null {
  for (let i = 0; i < 81; i++) {
    if (b.values[i] === 0 && popcount(b.cands[i]) === 1) {
      const digit = digitsOf(b.cands[i])[0];
      return {
        technique: 'nakedSingle',
        placements: [{ cell: i, digit }],
        eliminations: [],
        cells: [i],
        description: `${cellName(i)} can only be ${digit}.`,
      };
    }
  }
  return null;
}

function hiddenSingle(b: LogicBoard): Step | null {
  for (let u = 0; u < 27; u++) {
    for (let d = 1; d <= 9; d++) {
      const spots = UNITS[u].filter((i) => b.has(i, d));
      if (spots.length === 1) {
        return {
          technique: 'hiddenSingle',
          placements: [{ cell: spots[0], digit: d }],
          eliminations: [],
          cells: [spots[0]],
          description: `In ${unitName(u)}, ${d} can only go in ${cellName(spots[0])}.`,
        };
      }
    }
  }
  return null;
}

// --- Intersections -----------------------------------------------------------

function pointing(b: LogicBoard): Step | null {
  for (let bx = 0; bx < 9; bx++) {
    for (let d = 1; d <= 9; d++) {
      const spots = BOXES[bx].filter((i) => b.has(i, d));
      if (spots.length < 2) continue;
      for (const [line, lineOf, name] of [
        [ROWS, ROW, 'row'],
        [COLS, COL, 'column'],
      ] as const) {
        const l = lineOf[spots[0]];
        if (!spots.every((i) => lineOf[i] === l)) continue;
        const elims = line[l]
          .filter((i) => BOX[i] !== bx && b.has(i, d))
          .map((cell) => ({ cell, digit: d }));
        if (elims.length) {
          return {
            technique: 'pointing',
            placements: [],
            eliminations: elims,
            cells: spots,
            description: `In box ${bx + 1}, ${d} must be in ${name} ${l + 1}, so it can be removed from the rest of that ${name}.`,
          };
        }
      }
    }
  }
  return null;
}

function boxLine(b: LogicBoard): Step | null {
  for (const [lines, name] of [
    [ROWS, 'row'],
    [COLS, 'column'],
  ] as const) {
    for (let l = 0; l < 9; l++) {
      for (let d = 1; d <= 9; d++) {
        const spots = lines[l].filter((i) => b.has(i, d));
        if (spots.length < 2) continue;
        const bx = BOX[spots[0]];
        if (!spots.every((i) => BOX[i] === bx)) continue;
        const inLine = new Set(lines[l]);
        const elims = BOXES[bx]
          .filter((i) => !inLine.has(i) && b.has(i, d))
          .map((cell) => ({ cell, digit: d }));
        if (elims.length) {
          return {
            technique: 'boxLine',
            placements: [],
            eliminations: elims,
            cells: spots,
            description: `In ${name} ${l + 1}, ${d} must be in box ${bx + 1}, so it can be removed from the rest of that box.`,
          };
        }
      }
    }
  }
  return null;
}

// --- Subsets -----------------------------------------------------------------

function nakedSubset(k: 2 | 3): (b: LogicBoard) => Step | null {
  const technique: Technique = k === 2 ? 'nakedPair' : 'nakedTriple';
  return (b) => {
    for (let u = 0; u < 27; u++) {
      const empty = UNITS[u].filter((i) => b.values[i] === 0);
      const small = empty.filter((i) => {
        const n = popcount(b.cands[i]);
        return n >= 2 && n <= k;
      });
      for (const group of combinations(small, k)) {
        const union = group.reduce((m, i) => m | b.cands[i], 0);
        if (popcount(union) !== k) continue;
        const digits = digitsOf(union);
        const elims: CellDigit[] = [];
        for (const i of empty) {
          if (group.includes(i)) continue;
          for (const d of digits) if (b.has(i, d)) elims.push({ cell: i, digit: d });
        }
        if (elims.length) {
          return {
            technique,
            placements: [],
            eliminations: elims,
            cells: group,
            description: `${cellList(group)} in ${unitName(u)} only hold ${digits.join(', ')}, so those digits can be removed from the rest of the ${unitName(u).split(' ')[0]}.`,
          };
        }
      }
    }
    return null;
  };
}

function hiddenSubset(k: 2 | 3): (b: LogicBoard) => Step | null {
  const technique: Technique = k === 2 ? 'hiddenPair' : 'hiddenTriple';
  return (b) => {
    for (let u = 0; u < 27; u++) {
      const unit = UNITS[u];
      const positions = new Map<number, number>(); // digit -> bitmask of unit indices
      for (let d = 1; d <= 9; d++) {
        let m = 0;
        unit.forEach((i, idx) => {
          if (b.has(i, d)) m |= 1 << idx;
        });
        const n = popcount(m);
        if (n >= 2 && n <= k) positions.set(d, m);
      }
      for (const digits of combinations([...positions.keys()], k)) {
        const union = digits.reduce((m, d) => m | positions.get(d)!, 0);
        if (popcount(union) !== k) continue;
        const cells = unit.filter((_, idx) => union & (1 << idx));
        const keep = digits.reduce((m, d) => m | (1 << d), 0);
        const elims: CellDigit[] = [];
        for (const i of cells) {
          for (const d of digitsOf(b.cands[i] & ~keep)) elims.push({ cell: i, digit: d });
        }
        if (elims.length) {
          return {
            technique,
            placements: [],
            eliminations: elims,
            cells,
            description: `In ${unitName(u)}, ${digits.join(', ')} can only go in ${cellList(cells)}, so other candidates can be removed from those cells.`,
          };
        }
      }
    }
    return null;
  };
}

// --- Fish ----------------------------------------------------------------------

function fish(n: 2 | 3): (b: LogicBoard) => Step | null {
  const technique: Technique = n === 2 ? 'xWing' : 'swordfish';
  const label = n === 2 ? 'X-Wing' : 'Swordfish';
  return (b) => {
    for (let d = 1; d <= 9; d++) {
      for (const [base, cover, baseName, coverName] of [
        [ROWS, COLS, 'rows', 'columns'],
        [COLS, ROWS, 'columns', 'rows'],
      ] as const) {
        const masks = new Map<number, number>(); // base line -> bitmask of cover lines
        for (let l = 0; l < 9; l++) {
          let m = 0;
          base[l].forEach((i, idx) => {
            if (b.has(i, d)) m |= 1 << idx;
          });
          const count = popcount(m);
          if (count >= 2 && count <= n) masks.set(l, m);
        }
        for (const lines of combinations([...masks.keys()], n)) {
          const union = lines.reduce((m, l) => m | masks.get(l)!, 0);
          if (popcount(union) !== n) continue;
          const coverLines = [...Array(9).keys()].filter((c) => union & (1 << c));
          const baseCells = new Set(lines.flatMap((l) => base[l]));
          const elims: CellDigit[] = [];
          for (const c of coverLines) {
            for (const i of cover[c]) {
              if (!baseCells.has(i) && b.has(i, d)) elims.push({ cell: i, digit: d });
            }
          }
          if (elims.length) {
            const cells = lines.flatMap((l) => base[l].filter((i) => b.has(i, d)));
            return {
              technique,
              placements: [],
              eliminations: elims,
              cells,
              description: `${label} on ${d}: in ${baseName} ${lines.map((l) => l + 1).join(', ')}, ${d} is confined to ${coverName} ${coverLines.map((c) => c + 1).join(', ')}, so it can be removed from the rest of those ${coverName}.`,
            };
          }
        }
      }
    }
    return null;
  };
}

// --- Wings & colouring -----------------------------------------------------------

function xyWing(b: LogicBoard): Step | null {
  const bivalue = (i: number) => b.values[i] === 0 && popcount(b.cands[i]) === 2;
  for (let p = 0; p < 81; p++) {
    if (!bivalue(p)) continue;
    const pm = b.cands[p];
    const wings = PEERS[p].filter(
      (w) => bivalue(w) && b.cands[w] !== pm && popcount(b.cands[w] & pm) === 1,
    );
    for (let a = 0; a < wings.length; a++) {
      for (let c = a + 1; c < wings.length; c++) {
        const w1 = wings[a];
        const w2 = wings[c];
        const m1 = b.cands[w1];
        const m2 = b.cands[w2];
        if ((m1 & pm) === (m2 & pm)) continue;
        const z = m1 & ~pm;
        if (z !== (m2 & ~pm)) continue;
        const digit = digitsOf(z)[0];
        const elims: CellDigit[] = [];
        for (let i = 0; i < 81; i++) {
          if (i === p || i === w1 || i === w2) continue;
          if (b.has(i, digit) && sees(i, w1) && sees(i, w2)) elims.push({ cell: i, digit });
        }
        if (elims.length) {
          return {
            technique: 'xyWing',
            placements: [],
            eliminations: elims,
            cells: [p, w1, w2],
            description: `XY-Wing: ${cellName(p)} (${digitsOf(pm).join('/')}) with ${cellName(w1)} and ${cellName(w2)} means one of the wings is ${digit}, so ${digit} can be removed from cells that see both.`,
          };
        }
      }
    }
  }
  return null;
}

function simpleColouring(b: LogicBoard): Step | null {
  for (let d = 1; d <= 9; d++) {
    const links = new Map<number, number[]>();
    for (const unit of UNITS) {
      const spots = unit.filter((i) => b.has(i, d));
      if (spots.length !== 2) continue;
      const [x, y] = spots;
      if (!links.has(x)) links.set(x, []);
      if (!links.has(y)) links.set(y, []);
      links.get(x)!.push(y);
      links.get(y)!.push(x);
    }

    const colour = new Map<number, 0 | 1>();
    for (const start of links.keys()) {
      if (colour.has(start)) continue;
      const component: number[] = [];
      const queue = [start];
      colour.set(start, 0);
      while (queue.length) {
        const i = queue.shift()!;
        component.push(i);
        for (const j of links.get(i)!) {
          if (!colour.has(j)) {
            colour.set(j, colour.get(i) === 0 ? 1 : 0);
            queue.push(j);
          }
        }
      }
      if (component.length < 3) continue;
      const groups: [number[], number[]] = [[], []];
      for (const i of component) groups[colour.get(i)!].push(i);

      // Colour wrap: two cells of one colour see each other, so that colour is false.
      for (const c of [0, 1] as const) {
        const g = groups[c];
        const clash = g.some((i, idx) => g.slice(idx + 1).some((j) => sees(i, j)));
        if (clash) {
          return {
            technique: 'simpleColouring',
            placements: [],
            eliminations: g.map((cell) => ({ cell, digit: d })),
            cells: component,
            description: `Colouring on ${d}: two cells of the same colour see each other, so ${d} can be removed from every cell of that colour.`,
          };
        }
      }

      // Colour trap: a cell seeing both colours can't hold the digit.
      const inComponent = new Set(component);
      const elims: CellDigit[] = [];
      for (let i = 0; i < 81; i++) {
        if (inComponent.has(i) || !b.has(i, d)) continue;
        if (groups[0].some((j) => sees(i, j)) && groups[1].some((j) => sees(i, j))) {
          elims.push({ cell: i, digit: d });
        }
      }
      if (elims.length) {
        return {
          technique: 'simpleColouring',
          placements: [],
          eliminations: elims,
          cells: component,
          description: `Colouring on ${d}: one of the two colours must be ${d}, so cells seeing both colours can't be ${d}.`,
        };
      }
    }
  }
  return null;
}

// --- Solving & grading ---------------------------------------------------------------

const TECHNIQUES: readonly ((b: LogicBoard) => Step | null)[] = [
  nakedSingle,
  hiddenSingle,
  pointing,
  boxLine,
  nakedSubset(2),
  hiddenSubset(2),
  nakedSubset(3),
  hiddenSubset(3),
  fish(2),
  fish(3),
  xyWing,
  simpleColouring,
];

/** The easiest available step, or null if none of the techniques apply. */
export function nextStep(b: LogicBoard): Step | null {
  for (const t of TECHNIQUES) {
    const step = t(b);
    if (step) return step;
  }
  return null;
}

export interface LogicResult {
  solved: boolean;
  steps: Step[];
  /** Hardest level of technique used; null if the puzzle couldn't be solved by logic. */
  level: Level | null;
}

export function logicSolve(grid: Grid): LogicResult {
  const b = LogicBoard.fromGrid(grid);
  const steps: Step[] = [];
  let hardest: Level = 'novice';
  while (!b.isSolved()) {
    const step = nextStep(b);
    if (!step) return { solved: false, steps, level: null };
    const level = TECHNIQUE_LEVEL[step.technique];
    if (levelRank(level) > levelRank(hardest)) hardest = level;
    b.apply(step);
    steps.push(step);
  }
  return { solved: true, steps, level: hardest };
}

/** The level a puzzle belongs to, or null if it needs techniques beyond Hard. */
export function grade(grid: Grid): Level | null {
  return logicSolve(grid).level;
}
