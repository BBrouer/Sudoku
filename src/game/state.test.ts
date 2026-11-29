import { describe, expect, it } from 'vitest';
import { generate } from '@/engine';
import {
  applyHint,
  clashingNotes,
  conflicts,
  isFilledWrong,
  digitCounts,
  enterDigit,
  erase,
  getHint,
  grids,
  hintsLeft,
  isWrong,
  newGame,
  recordHint,
  redo,
  tick,
  toggleNote,
  undo,
} from './state';

const puzzle = generate('normal', 3)!;
const { givens, solution } = grids(puzzle);
const empty = [...givens.keys()].filter((i) => givens[i] === 0);
const given = [...givens.keys()].find((i) => givens[i] !== 0)!;
const cell = empty[0];
const right = solution[cell];
const wrong = (right % 9) + 1;

describe('game state', () => {
  it('starts with the givens', () => {
    const g = newGame(puzzle);
    expect(g.values).toEqual(Array.from(givens));
    expect(g.completed).toBe(false);
  });

  it('ignores edits to givens', () => {
    const g = newGame(puzzle);
    expect(enterDigit(g, given, 1)).toBe(g);
    expect(erase(g, given)).toBe(g);
  });

  it('counts mistakes and flags wrong entries', () => {
    let g = enterDigit(newGame(puzzle), cell, wrong);
    expect(g.mistakes).toBe(1);
    expect(isWrong(g, cell)).toBe(true);
    g = enterDigit(g, cell, right);
    expect(g.mistakes).toBe(1);
    expect(isWrong(g, cell)).toBe(false);
  });

  it('toggles a digit off when entered twice', () => {
    let g = enterDigit(newGame(puzzle), cell, right);
    g = enterDigit(g, cell, right);
    expect(g.values[cell]).toBe(0);
  });

  it('removes the placed digit from peer notes, undoably', () => {
    const peer = empty.find((i) => i !== cell && Math.floor(i / 9) === Math.floor(cell / 9))!;
    let g = toggleNote(newGame(puzzle), peer, right);
    expect(g.notes[peer]).toBe(1 << right);
    g = enterDigit(g, cell, right);
    expect(g.notes[peer]).toBe(0);
    g = undo(g);
    expect(g.values[cell]).toBe(0);
    expect(g.notes[peer]).toBe(1 << right);
    g = redo(g);
    expect(g.values[cell]).toBe(right);
    expect(g.notes[peer]).toBe(0);
  });

  it('remembers that notes were used', () => {
    expect(toggleNote(newGame(puzzle), cell, 1).usedNotes).toBe(true);
  });

  it('keeps peer notes when auto-removal is off', () => {
    const peer = empty.find((i) => i !== cell && Math.floor(i / 9) === Math.floor(cell / 9))!;
    const g = enterDigit(toggleNote(newGame(puzzle), peer, right), cell, right, false);
    expect(g.notes[peer]).toBe(1 << right);
  });

  it('finds duplicates and a full but wrong grid', () => {
    const peer = empty.find((i) => i !== cell && Math.floor(i / 9) === Math.floor(cell / 9))!;
    let g = enterDigit(enterDigit(newGame(puzzle), cell, right), peer, right);
    expect(conflicts(g)).toEqual(new Set([cell, peer]));
    expect(isFilledWrong(g)).toBe(false);
    g = newGame(puzzle);
    for (const i of empty) g = enterDigit(g, i, i === cell ? wrong : solution[i]);
    expect(isFilledWrong(g)).toBe(true);
    expect(g.completed).toBe(false);
  });

  it('finds notes that clash with placed digits', () => {
    const peer = empty.find((i) => i !== cell && Math.floor(i / 9) === Math.floor(cell / 9))!;
    let g = toggleNote(toggleNote(newGame(puzzle), cell, right), cell, wrong);
    // Placing `wrong` in a peer without auto-removal leaves a clashing note behind.
    g = enterDigit(g, peer, wrong, false);
    expect(clashingNotes(g, cell)).toBe(1 << wrong);
    expect(clashingNotes(g, peer)).toBe(0);
  });

  it('clears redo on a new move', () => {
    let g = undo(enterDigit(newGame(puzzle), cell, right));
    expect(g.redo).toHaveLength(1);
    g = toggleNote(g, cell, 1);
    expect(g.redo).toHaveLength(0);
  });

  it('completes when every cell matches, then freezes', () => {
    let g = newGame(puzzle);
    for (const i of empty) g = enterDigit(g, i, solution[i]);
    expect(g.completed).toBe(true);
    expect(tick(g, 1000).elapsedMs).toBe(g.elapsedMs);
    expect(undo(g)).toBe(g);
    expect(digitCounts(g).slice(1)).toEqual(new Array(9).fill(9));
  });

  it('solves the puzzle by applying hints', () => {
    let g = enterDigit(newGame(puzzle), cell, wrong);
    for (let n = 0; n < 1000 && !g.completed; n++) {
      const hint = getHint(g);
      expect(hint.kind).not.toBe('reveal');
      g = applyHint(recordHint(g, hint), hint);
    }
    expect(g.completed).toBe(true);
    // The first hint pointed out the mistake; the rest each name their technique.
    expect(g.hintTechniques).toHaveLength(g.hintsUsed - 1);
    expect(g.hintTechniques).toContain('nakedSingle');
    expect(g.usedNotes).toBeUndefined();
    expect(getHint(g)).toEqual({ kind: 'solved' });
  });

  it('limits hints on harder levels', () => {
    expect(hintsLeft(newGame(puzzle))).toBe(Infinity);
    const hard = newGame(generate('hard', 1)!);
    expect(hintsLeft(recordHint(hard))).toBe(2);
  });
});
