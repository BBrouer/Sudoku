import { describe, expect, it } from 'vitest';
import {
  GIVEN_RANGE,
  LEVELS,
  LogicBoard,
  type Puzzle,
  type Technique,
  countSolutions,
  createRng,
  findHint,
  generate,
  grade,
  logicSolve,
  parseGrid,
  solve,
} from './index';

const EASY = parseGrid('530070000600195000098000060800060003400803001700020006060000280000419005000080079');
const EASY_SOLUTION = parseGrid('534678912672195348198342567859761423426853791713924856961537284287419635345286179');
// "AI Escargot": needs techniques well beyond Hard.
const ESCARGOT = parseGrid('100007090030020008009600500005300900010080002600004000300000010040000007007000300');

describe('rng', () => {
  it('is deterministic per seed', () => {
    const a = createRng(123);
    const b = createRng(123);
    expect(Array.from({ length: 5 }, () => a.next())).toEqual(Array.from({ length: 5 }, () => b.next()));
  });

  it('keeps range() within bounds', () => {
    const rng = createRng(1);
    for (let i = 0; i < 1000; i++) {
      const n = rng.range(3, 7);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(7);
    }
  });
});

describe('solver', () => {
  it('solves a known puzzle', () => {
    expect(solve(EASY)).toEqual(EASY_SOLUTION);
  });

  it('counts solutions up to the limit', () => {
    expect(countSolutions(EASY)).toBe(1);
    expect(countSolutions(new Uint8Array(81))).toBe(2);
    const halfEmpty = EASY_SOLUTION.slice();
    halfEmpty.fill(0, 0, 54);
    expect(countSolutions(halfEmpty)).toBe(2);
  });

  it('rejects conflicting givens', () => {
    const bad = EASY.slice();
    bad[2] = 5; // second 5 in row 1
    expect(countSolutions(bad)).toBe(0);
    expect(solve(bad)).toBeNull();
  });
});

describe('logic solver', () => {
  it('grades an easy puzzle as novice', () => {
    expect(grade(EASY)).toBe('novice');
  });

  it('refuses puzzles beyond Hard', () => {
    const result = logicSolve(ESCARGOT);
    expect(result.solved).toBe(false);
    expect(result.level).toBeNull();
  });
});

// Generated once and shared: 12 puzzles per level.
const puzzles: Puzzle[] = LEVELS.flatMap((level) =>
  Array.from({ length: 12 }, (_, i) => generate(level, i + 1)!),
);

describe('generator', () => {
  it('produces a puzzle for every level and seed', () => {
    expect(puzzles.every(Boolean)).toBe(true);
  });

  it('is deterministic in (level, seed)', () => {
    expect(generate('normal', 7)).toEqual(generate('normal', 7));
    expect(generate('normal', 7)).not.toEqual(generate('normal', 8));
  });

  it.each(LEVELS)('%s puzzles are unique, in range and graded correctly', (level) => {
    for (const p of puzzles.filter((q) => q.level === level)) {
      const givens = parseGrid(p.givens);
      const count = givens.filter((d) => d !== 0).length;
      expect(count).toBeGreaterThanOrEqual(GIVEN_RANGE[level][0]);
      expect(count).toBeLessThanOrEqual(GIVEN_RANGE[level][1]);
      expect(countSolutions(givens)).toBe(1);
      expect(Array.from(solve(givens)!).join('')).toBe(p.solution);
      expect(grade(givens)).toBe(level);
      expect(p.id).toBe(`1-${level}-${p.seed}`);
    }
  });
});

describe('techniques', () => {
  it('every step is consistent with the solution, and every technique is exercised', () => {
    const seen = new Set<Technique>();
    for (const p of puzzles) {
      const solution = parseGrid(p.solution);
      for (const step of logicSolve(parseGrid(p.givens)).steps) {
        seen.add(step.technique);
        for (const { cell, digit } of step.placements) {
          expect(digit, `${step.technique} placed wrong digit`).toBe(solution[cell]);
        }
        for (const { cell, digit } of step.eliminations) {
          expect(digit, `${step.technique} removed the solution`).not.toBe(solution[cell]);
        }
      }
    }
    expect([...seen].sort()).toEqual(
      [
        'nakedSingle', 'hiddenSingle', 'pointing', 'boxLine', 'nakedPair', 'hiddenPair',
        'nakedTriple', 'hiddenTriple', 'xWing', 'swordfish', 'xyWing', 'simpleColouring',
      ].sort(),
    );
  });
});

describe('hints', () => {
  it('flags a wrong entry first', () => {
    const current = EASY.slice();
    current[2] = 1; // solution is 4
    expect(findHint(current, EASY_SOLUTION)).toEqual({ kind: 'mistake', cell: 2 });
  });

  it('reports a solved grid', () => {
    expect(findHint(EASY_SOLUTION, EASY_SOLUTION)).toEqual({ kind: 'solved' });
  });

  it('following hints solves a Hard puzzle', () => {
    const p = puzzles.find((q) => q.level === 'hard')!;
    const solution = parseGrid(p.solution);
    const current = parseGrid(p.givens);
    for (let n = 0; n < 500; n++) {
      const hint = findHint(current, solution);
      if (hint.kind === 'solved') break;
      expect(hint.kind).toBe('step');
      if (hint.kind !== 'step') return;
      expect(hint.step.description.length).toBeGreaterThan(0);
      // Eliminations aren't stored in the grid, so advance by solving logically
      // from here and taking the next placement.
      const board = LogicBoard.fromGrid(current);
      const next = logicSolve(current).steps.find((s) => s.placements.length)!;
      board.apply(next);
      current.set(board.values);
    }
    expect(Array.from(current).join('')).toBe(p.solution);
  });
});
