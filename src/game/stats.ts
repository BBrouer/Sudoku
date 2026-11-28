// Per-level statistics. Pure functions here; persistence lives in storage.ts.

import { LEVELS, type Level } from '@/engine';

export interface LevelStats {
  started: number;
  won: number;
  /** Sum of total times (solve time + penalties) of won games, for the average. */
  totalWonMs: number;
  /** Fastest total time (solve time + hint and mistake penalties). */
  bestMs: number | null;
  currentStreak: number;
  bestStreak: number;
}

export type Stats = Record<Level, LevelStats>;

export const emptyLevelStats = (): LevelStats => ({
  started: 0,
  won: 0,
  totalWonMs: 0,
  bestMs: null,
  currentStreak: 0,
  bestStreak: 0,
});

export const emptyStats = (): Stats =>
  Object.fromEntries(LEVELS.map((l) => [l, emptyLevelStats()])) as Stats;

function updateLevel(stats: Stats, level: Level, fn: (s: LevelStats) => LevelStats): Stats {
  return { ...stats, [level]: fn(stats[level]) };
}

export function recordStart(stats: Stats, level: Level): Stats {
  return updateLevel(stats, level, (s) => ({ ...s, started: s.started + 1 }));
}

/** A game left unfinished in favour of a new one ends the win streak. */
export function recordAbandon(stats: Stats, level: Level): Stats {
  return updateLevel(stats, level, (s) => ({ ...s, currentStreak: 0 }));
}

export interface WinResult {
  stats: Stats;
  isNewBest: boolean;
}

/** `totalMs` is the solve time plus hint and mistake penalties (see shared/score). */
export function recordWin(stats: Stats, level: Level, totalMs: number): WinResult {
  const s = stats[level];
  const isNewBest = s.bestMs === null || totalMs < s.bestMs;
  const streak = s.currentStreak + 1;
  return {
    isNewBest,
    stats: updateLevel(stats, level, () => ({
      ...s,
      won: s.won + 1,
      totalWonMs: s.totalWonMs + totalMs,
      bestMs: isNewBest ? totalMs : s.bestMs,
      currentStreak: streak,
      bestStreak: Math.max(s.bestStreak, streak),
    })),
  };
}

export function winRate(s: LevelStats): number | null {
  return s.started ? s.won / s.started : null;
}

export function averageMs(s: LevelStats): number | null {
  return s.won ? s.totalWonMs / s.won : null;
}
