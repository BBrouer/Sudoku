// Scoring (SPEC.md §7.2), shared by the app and the API so both agree.

import type { Level } from '../engine/types';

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

/** base × clamp(par / time, 0.5, 2) − 50 per hint − 10 per mistake, never below 0. */
export function computeScore(level: Level, elapsedMs: number, mistakes: number, hints: number): number {
  const factor = Math.min(2, Math.max(0.5, PAR_MS[level] / Math.max(elapsedMs, 1)));
  return Math.max(0, Math.round(SCORE_BASE[level] * factor - 50 * hints - 10 * mistakes));
}

/** Local calendar date as YYYY-MM-DD; the daily puzzle follows the player's own day. */
export function localDate(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
