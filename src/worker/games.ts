// Game start/finish with server-side checks, and the daily puzzle.
//
// Checks are deliberately cheap (Workers' free plan allows ~10 ms of CPU per
// request), so puzzles are never regenerated here. Instead: the finished grid
// must be a valid solution of the givens recorded at start, the givens must
// have a unique solution and fit the level's given range, and the claimed time
// can't be shorter than the real time since the server saw the start.

import { countSolutions } from '../engine/solver';
import { GIVEN_RANGE, LEVELS, type Level } from '../engine/types';
import { computeScore } from '../shared/score';
import type { User } from './auth';
import type { Env } from './env';
import { HttpError } from './http';

const HINT_LIMIT: Record<Level, number> = { novice: Infinity, normal: Infinity, experienced: 3, hard: 3 };
/** Faster than this is not a plausible human solve. */
const MIN_SOLVE_MS = 20_000;
/** Allowance for clock drift and request latency. */
const TIME_SLACK_MS = 60_000;
const DAY_MS = 24 * 60 * 60_000;

function parseLevel(raw: unknown): Level {
  if (typeof raw !== 'string' || !(LEVELS as readonly string[]).includes(raw)) throw new HttpError(400, 'Unknown level.');
  return raw as Level;
}

function parseGrid(raw: unknown, allowEmpty: boolean): number[] {
  if (typeof raw !== 'string' || !(allowEmpty ? /^[0-9]{81}$/ : /^[1-9]{81}$/).test(raw)) {
    throw new HttpError(400, 'Invalid grid.');
  }
  return Array.from(raw, Number);
}

/** The daily puzzle date must be the player's "today": within a day of UTC today either way. */
export function checkDailyDate(date: unknown, now = Date.now()): string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'Invalid date.');
  const t = Date.parse(`${date}T00:00:00Z`);
  const today = Date.parse(`${new Date(now).toISOString().slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(t) || Math.abs(t - today) > DAY_MS) throw new HttpError(400, 'That daily puzzle is not available.');
  return date;
}

export async function getDaily(env: Env, user: User, rawDate: unknown, rawLevel: unknown) {
  const date = checkDailyDate(rawDate);
  const level = parseLevel(rawLevel);
  const row = await env.DB.prepare('SELECT givens FROM daily_puzzles WHERE date = ? AND level = ?')
    .bind(date, level)
    .first<{ givens: string }>();
  if (!row) throw new HttpError(404, 'No daily puzzle today.');
  const played = await env.DB.prepare(
    'SELECT finished_at FROM games WHERE user_id = ? AND daily_date = ? AND level = ?',
  )
    .bind(user.id, date, level)
    .first<{ finished_at: number | null }>();
  return { id: `daily-${date}-${level}`, date, level, givens: row.givens, finished: Boolean(played?.finished_at) };
}

/** Which of today's daily puzzles the player has finished. */
export async function dailyStatus(env: Env, user: User, rawDate: unknown) {
  const date = checkDailyDate(rawDate);
  const { results } = await env.DB.prepare(
    'SELECT level FROM games WHERE user_id = ? AND daily_date = ? AND finished_at IS NOT NULL',
  )
    .bind(user.id, date)
    .all<{ level: Level }>();
  return { date, finished: results.map((r) => r.level) };
}

export async function startGame(
  env: Env,
  user: User,
  body: { level?: unknown; puzzleId?: unknown; givens?: unknown; daily?: unknown },
) {
  const level = parseLevel(body.level);
  const givensText = typeof body.givens === 'string' ? body.givens : '';
  const givens = parseGrid(givensText, true);
  const now = Date.now();

  if (body.daily !== undefined && body.daily !== null) {
    const date = checkDailyDate(body.daily);
    const puzzle = await env.DB.prepare('SELECT givens FROM daily_puzzles WHERE date = ? AND level = ?')
      .bind(date, level)
      .first<{ givens: string }>();
    if (!puzzle || puzzle.givens !== givensText) throw new HttpError(400, 'That is not today’s puzzle.');
    const existing = await env.DB.prepare(
      'SELECT id, started_at, finished_at FROM games WHERE user_id = ? AND daily_date = ? AND level = ?',
    )
      .bind(user.id, date, level)
      .first<{ id: string; started_at: number; finished_at: number | null }>();
    if (existing?.finished_at) throw new HttpError(409, 'You have already played this daily puzzle.');
    if (existing) return { gameId: existing.id, startedAt: existing.started_at };
    const id = crypto.randomUUID();
    await env.DB.prepare(
      'INSERT INTO games (id, user_id, level, puzzle_id, givens, daily_date, started_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(id, user.id, level, `daily-${date}-${level}`, givensText, date, now)
      .run();
    return { gameId: id, startedAt: now };
  }

  const count = givens.filter((d) => d !== 0).length;
  const [min, max] = GIVEN_RANGE[level];
  if (count < min || count > max) throw new HttpError(400, 'That puzzle does not match its level.');
  const puzzleId = typeof body.puzzleId === 'string' ? body.puzzleId.slice(0, 64) : '';
  const id = crypto.randomUUID();
  await env.DB.prepare(
    'INSERT INTO games (id, user_id, level, puzzle_id, givens, started_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(id, user.id, level, puzzleId, givensText, now)
    .run();
  return { gameId: id, startedAt: now };
}

function isValidSolution(grid: number[], givens: number[]): boolean {
  for (let i = 0; i < 81; i++) if (givens[i] && givens[i] !== grid[i]) return false;
  const seen = (cells: number[]) => new Set(cells.map((i) => grid[i])).size === 9;
  for (let k = 0; k < 9; k++) {
    const row = Array.from({ length: 9 }, (_, j) => k * 9 + j);
    const col = Array.from({ length: 9 }, (_, j) => j * 9 + k);
    const box = Array.from({ length: 9 }, (_, j) => (Math.floor(k / 3) * 3 + Math.floor(j / 3)) * 9 + (k % 3) * 3 + (j % 3));
    if (!seen(row) || !seen(col) || !seen(box)) return false;
  }
  return true;
}

interface GameRow {
  id: string;
  level: Level;
  givens: string;
  daily_date: string | null;
  started_at: number;
  finished_at: number | null;
}

export async function finishGame(
  env: Env,
  user: User,
  gameId: string,
  body: { grid?: unknown; elapsedMs?: unknown; mistakes?: unknown; hints?: unknown },
) {
  const game = await env.DB.prepare('SELECT * FROM games WHERE id = ? AND user_id = ?')
    .bind(gameId, user.id)
    .first<GameRow>();
  if (!game) throw new HttpError(404, 'Game not found.');
  if (game.finished_at) throw new HttpError(409, 'This game was already submitted.');

  const grid = parseGrid(body.grid, false);
  const givens = Array.from(game.givens, Number);
  if (!isValidSolution(grid, givens)) throw new HttpError(400, 'That is not a solution to the puzzle.');
  // Daily puzzles are checked when loaded; for others, the givens must have one solution.
  if (!game.daily_date && countSolutions(givens) !== 1) throw new HttpError(400, 'That puzzle has no unique solution.');

  const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : -1);
  const elapsedMs = int(body.elapsedMs);
  const mistakes = int(body.mistakes);
  const hints = int(body.hints);
  if (elapsedMs < 0 || mistakes < 0 || hints < 0) throw new HttpError(400, 'Invalid result.');
  if (hints > HINT_LIMIT[game.level]) throw new HttpError(400, 'Too many hints for this level.');
  const now = Date.now();
  if (elapsedMs < MIN_SOLVE_MS || elapsedMs > now - game.started_at + TIME_SLACK_MS) {
    throw new HttpError(400, 'That solve time is not possible.');
  }

  const score = computeScore(game.level, elapsedMs, mistakes, hints);
  await env.DB.prepare(
    'UPDATE games SET finished_at = ?, elapsed_ms = ?, mistakes = ?, hints = ?, score = ? WHERE id = ?',
  )
    .bind(now, elapsedMs, mistakes, hints, score, game.id)
    .run();
  return { score };
}
