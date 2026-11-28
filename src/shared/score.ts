// Scoring (SPEC.md §7.2), shared by the app and the API so both agree.
//
// Hints and mistakes cost time: the total time is the solve time plus a
// penalty for each. Best times, the daily ranking and the score all use it.

import type { Level } from '../engine/types';

export const HINT_PENALTY_MS = 30_000;
export const MISTAKE_PENALTY_MS = 10_000;

export const SCORE_BASE: Record<Level, number> = {
  novice: 100,
  normal: 250,
  experienced: 500,
  hard: 1000,
};

export const PAR_MS: Record<Level, number> = {
  novice: 6 * 60_000,
  normal: 12 * 60_000,
  experienced: 20 * 60_000,
  hard: 30 * 60_000,
};

/** Solve time plus the hint and mistake penalties. */
export function totalTime(elapsedMs: number, mistakes: number, hints: number): number {
  return elapsedMs + hints * HINT_PENALTY_MS + mistakes * MISTAKE_PENALTY_MS;
}

export interface ScoreBreakdown {
  elapsedMs: number;
  hints: number;
  hintPenaltyMs: number;
  mistakes: number;
  mistakePenaltyMs: number;
  totalMs: number;
  base: number;
  parMs: number;
  /** par / total time, kept between 0.5 and 2. */
  speed: number;
  score: number;
}

export function scoreBreakdown(level: Level, elapsedMs: number, mistakes: number, hints: number): ScoreBreakdown {
  const totalMs = totalTime(elapsedMs, mistakes, hints);
  const parMs = PAR_MS[level];
  const speed = Math.min(2, Math.max(0.5, parMs / Math.max(totalMs, 1)));
  const base = SCORE_BASE[level];
  return {
    elapsedMs,
    hints,
    hintPenaltyMs: hints * HINT_PENALTY_MS,
    mistakes,
    mistakePenaltyMs: mistakes * MISTAKE_PENALTY_MS,
    totalMs,
    base,
    parMs,
    speed,
    score: Math.round(base * speed),
  };
}

/** Points for a game: base points for the level × speed (par / total time, 0.5–2). */
export function computeScore(level: Level, elapsedMs: number, mistakes: number, hints: number): number {
  return scoreBreakdown(level, elapsedMs, mistakes, hints).score;
}

/** Local calendar date as YYYY-MM-DD; the daily puzzle follows the player's own day. */
export function localDate(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
