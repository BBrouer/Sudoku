// Finished-game history (on this device) and the learning-focused summaries
// built from it: progress, techniques to practise, best games.

import { LEVELS, type Level, type Technique } from '@/engine';
import { totalTime } from '@/shared/score';
import type { GameState } from './state';

export const HISTORY_LIMIT = 200;

export interface GameRecord {
  puzzleId: string;
  level: Level;
  daily?: string;
  finishedAt: number;
  elapsedMs: number;
  /** Solve time plus hint and mistake penalties. */
  totalMs: number;
  hints: number;
  mistakes: number;
  hintTechniques: Technique[];
  usedNotes: boolean;
}

export function toRecord(game: GameState, finishedAt = Date.now()): GameRecord {
  return {
    puzzleId: game.puzzle.id,
    level: game.puzzle.level,
    ...(game.daily ? { daily: game.daily } : {}),
    finishedAt,
    elapsedMs: game.elapsedMs,
    totalMs: totalTime(game.elapsedMs, game.mistakes, game.hintsUsed),
    hints: game.hintsUsed,
    mistakes: game.mistakes,
    hintTechniques: game.hintTechniques ?? [],
    usedNotes: Boolean(game.usedNotes),
  };
}

/** Newest first, capped at HISTORY_LIMIT. */
export function addRecord(history: GameRecord[], record: GameRecord): GameRecord[] {
  return [record, ...history].slice(0, HISTORY_LIMIT);
}

export const isClean = (r: GameRecord) => r.hints === 0 && r.mistakes === 0;

export interface Period {
  games: number;
  clean: number;
  hintsPerGame: number;
  mistakesPerGame: number;
}

function period(records: GameRecord[]): Period | null {
  if (!records.length) return null;
  const sum = (f: (r: GameRecord) => number) => records.reduce((n, r) => n + f(r), 0);
  return {
    games: records.length,
    clean: records.filter(isClean).length,
    hintsPerGame: sum((r) => r.hints) / records.length,
    mistakesPerGame: sum((r) => r.mistakes) / records.length,
  };
}

/** The latest `size` games, and the `size` before them for comparison. */
export function progress(history: GameRecord[], size = 10): { recent: Period | null; before: Period | null } {
  return { recent: period(history.slice(0, size)), before: period(history.slice(size, size * 2)) };
}

/** Techniques you needed hints for, most often first. */
export function practise(history: GameRecord[]): { technique: Technique; count: number }[] {
  const counts = new Map<Technique, number>();
  for (const r of history) for (const t of r.hintTechniques) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].map(([technique, count]) => ({ technique, count })).sort((a, b) => b.count - a.count);
}

/** Fastest total time per level, or null if none played. */
export function bestByLevel(history: GameRecord[]): Record<Level, GameRecord | null> {
  const best = Object.fromEntries(LEVELS.map((l) => [l, null])) as Record<Level, GameRecord | null>;
  for (const r of history) {
    const b = best[r.level];
    if (!b || r.totalMs < b.totalMs) best[r.level] = r;
  }
  return best;
}
