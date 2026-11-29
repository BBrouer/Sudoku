// Game state and the pure functions that change it. Every player edit is
// recorded as a Move (a list of cell changes) so it can be undone and redone.

import { type Hint, type Level, LogicBoard, type Puzzle, type Technique, findHint, parseGrid } from '@/engine';
import { PEERS } from '@/engine/geometry';

export interface CellChange {
  cell: number;
  before: { value: number; notes: number };
  after: { value: number; notes: number };
}
export type Move = CellChange[];

export interface GameState {
  puzzle: Puzzle;
  values: number[];
  /** Pencil notes per cell, digit d is bit (1 << d). */
  notes: number[];
  undo: Move[];
  redo: Move[];
  elapsedMs: number;
  mistakes: number;
  hintsUsed: number;
  completed: boolean;
  /** Set when the server saw this game start, so the result can go to the scoreboard. */
  serverGameId?: string;
  /** Date (YYYY-MM-DD) when this is a daily puzzle. */
  daily?: string;
  /** The technique each hint explained (hints that only pointed out a mistake aren't listed). */
  hintTechniques?: Technique[];
  /** The player wrote notes themselves at some point. */
  usedNotes?: boolean;
}

/** Hints per game; Infinity means unlimited (SPEC.md §4). */
export const HINT_LIMIT: Record<Level, number> = {
  novice: Infinity,
  normal: Infinity,
  experienced: 3,
  hard: 3,
};

const parsed = new Map<string, { givens: Uint8Array; solution: Uint8Array }>();

export function grids(puzzle: Puzzle) {
  let g = parsed.get(puzzle.id);
  if (!g) {
    g = { givens: parseGrid(puzzle.givens), solution: parseGrid(puzzle.solution) };
    parsed.set(puzzle.id, g);
  }
  return g;
}

export function newGame(puzzle: Puzzle): GameState {
  return {
    puzzle,
    values: Array.from(grids(puzzle).givens),
    notes: new Array(81).fill(0),
    undo: [],
    redo: [],
    elapsedMs: 0,
    mistakes: 0,
    hintsUsed: 0,
    completed: false,
  };
}

export function isGiven(state: GameState, cell: number): boolean {
  return grids(state.puzzle).givens[cell] !== 0;
}

/** Cells whose digit also appears elsewhere in the same row, column or box. */
export function conflicts(state: GameState): Set<number> {
  const out = new Set<number>();
  for (let i = 0; i < 81; i++) {
    const v = state.values[i];
    if (v && PEERS[i].some((p) => state.values[p] === v)) out.add(i);
  }
  return out;
}

/** The cell's notes whose digit is already placed in its row, column or box (as a bitmask). */
export function clashingNotes(state: GameState, cell: number): number {
  let placed = 0;
  for (const p of PEERS[cell]) placed |= 1 << state.values[p];
  return state.notes[cell] & placed & ~1;
}

/** Every cell is filled but the grid isn't the solution. */
export function isFilledWrong(state: GameState): boolean {
  return !state.completed && state.values.every((v) => v !== 0);
}

export function isWrong(state: GameState, cell: number): boolean {
  const v = state.values[cell];
  return v !== 0 && v !== grids(state.puzzle).solution[cell];
}

export function hintsLeft(state: GameState): number {
  return HINT_LIMIT[state.puzzle.level] - state.hintsUsed;
}

/** How many of each digit are on the board, indexed 1..9. */
export function digitCounts(state: GameState): number[] {
  const counts = new Array(10).fill(0);
  for (const v of state.values) counts[v]++;
  return counts;
}

function applyChanges(state: GameState, move: Move, side: 'before' | 'after'): GameState {
  const values = state.values.slice();
  const notes = state.notes.slice();
  for (const change of move) {
    values[change.cell] = change[side].value;
    notes[change.cell] = change[side].notes;
  }
  const solution = grids(state.puzzle).solution;
  const completed = values.every((v, i) => v === solution[i]);
  return { ...state, values, notes, completed };
}

function commit(state: GameState, move: Move): GameState {
  if (move.length === 0) return state;
  return { ...applyChanges(state, move, 'after'), undo: [...state.undo, move], redo: [] };
}

function change(state: GameState, cell: number, value: number, notes: number): CellChange {
  return {
    cell,
    before: { value: state.values[cell], notes: state.notes[cell] },
    after: { value, notes },
  };
}

/**
 * Places a digit; entering the digit already in the cell clears it. With
 * `autoRemoveNotes`, the digit is also removed from the notes of every peer.
 */
export function enterDigit(state: GameState, cell: number, digit: number, autoRemoveNotes = true): GameState {
  if (state.completed || isGiven(state, cell)) return state;
  if (state.values[cell] === digit) return erase(state, cell);

  const move: Move = [change(state, cell, digit, 0)];
  const bit = 1 << digit;
  if (autoRemoveNotes) {
    for (const p of PEERS[cell]) {
      if (state.notes[p] & bit) move.push(change(state, p, state.values[p], state.notes[p] & ~bit));
    }
  }
  const next = commit(state, move);
  const wrong = digit !== grids(state.puzzle).solution[cell];
  return wrong ? { ...next, mistakes: next.mistakes + 1 } : next;
}

export function toggleNote(state: GameState, cell: number, digit: number): GameState {
  if (state.completed || state.values[cell] !== 0) return state;
  return { ...commit(state, [change(state, cell, 0, state.notes[cell] ^ (1 << digit))]), usedNotes: true };
}

export function erase(state: GameState, cell: number): GameState {
  if (state.completed || isGiven(state, cell)) return state;
  if (state.values[cell] === 0 && state.notes[cell] === 0) return state;
  return commit(state, [change(state, cell, 0, 0)]);
}

export function undo(state: GameState): GameState {
  const move = state.undo.at(-1);
  if (!move || state.completed) return state;
  return { ...applyChanges(state, move, 'before'), undo: state.undo.slice(0, -1), redo: [...state.redo, move] };
}

export function redo(state: GameState): GameState {
  const move = state.redo.at(-1);
  if (!move || state.completed) return state;
  return { ...applyChanges(state, move, 'after'), undo: [...state.undo, move], redo: state.redo.slice(0, -1) };
}

export function tick(state: GameState, ms: number): GameState {
  return state.completed ? state : { ...state, elapsedMs: state.elapsedMs + ms };
}

export function getHint(state: GameState): Hint {
  return findHint(state.values, grids(state.puzzle).solution, state.notes);
}

/** Counts a hint as used. Called when the hint is shown, not when applied. */
export function recordHint(state: GameState, hint?: Hint): GameState {
  const techniques = hint?.kind === 'step' ? [...(state.hintTechniques ?? []), hint.step.technique] : state.hintTechniques;
  return { ...state, hintsUsed: state.hintsUsed + 1, hintTechniques: techniques };
}

/** Carries out a hint on the board as a single undoable move. */
export function applyHint(state: GameState, hint: Hint): GameState {
  switch (hint.kind) {
    case 'solved':
      return state;
    case 'mistake':
      return erase(state, hint.cell);
    case 'reveal':
      return enterDigit(state, hint.cell, hint.digit);
    case 'step': {
      const { placements, eliminations } = hint.step;
      if (placements.length) return enterDigit(state, placements[0].cell, placements[0].digit);
      // Elimination-only step: fill in notes for the affected cells (from the
      // board's candidates if the player has none) minus the eliminated digits.
      const cands = LogicBoard.fromGrid(state.values).cands;
      const byCell = new Map<number, number>();
      for (const { cell, digit } of eliminations) {
        const current = byCell.get(cell) ?? (state.notes[cell] || cands[cell]);
        byCell.set(cell, current & ~(1 << digit));
      }
      return commit(
        state,
        [...byCell].map(([cell, notes]) => change(state, cell, 0, notes)),
      );
    }
  }
}
