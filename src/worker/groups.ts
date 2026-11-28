// Private groups and their leaderboards.

import { LEVELS, type Level } from '../engine/types';
import { HINT_PENALTY_MS, MISTAKE_PENALTY_MS } from '../shared/score';
import type { User } from './auth';
import type { Env } from './env';
import { HttpError, randomCode } from './http';

const MAX_OWNED_GROUPS = 10;
const MAX_MEMBERS = 50;

export interface Group {
  id: string;
  name: string;
  inviteCode: string;
  isOwner: boolean;
  memberCount: number;
}

interface GroupRow {
  id: string;
  name: string;
  invite_code: string;
  owner_id: string;
  member_count: number;
}

const toGroup = (r: GroupRow, userId: string): Group => ({
  id: r.id,
  name: r.name,
  inviteCode: r.invite_code,
  isOwner: r.owner_id === userId,
  memberCount: r.member_count,
});

export async function listGroups(env: Env, user: User): Promise<Group[]> {
  const { results } = await env.DB.prepare(
    `SELECT g.*, (SELECT COUNT(*) FROM group_members x WHERE x.group_id = g.id) AS member_count
     FROM groups g JOIN group_members m ON m.group_id = g.id
     WHERE m.user_id = ? ORDER BY m.joined_at`,
  )
    .bind(user.id)
    .all<GroupRow>();
  return results.map((r) => toGroup(r, user.id));
}

export async function createGroup(env: Env, user: User, rawName: unknown): Promise<Group> {
  const name = typeof rawName === 'string' ? rawName.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 1 || name.length > 40) throw new HttpError(400, 'Group names must be 1 to 40 characters.');
  const owned = await env.DB.prepare('SELECT COUNT(*) AS n FROM groups WHERE owner_id = ?')
    .bind(user.id)
    .first<{ n: number }>();
  if ((owned?.n ?? 0) >= MAX_OWNED_GROUPS) throw new HttpError(400, `You can own up to ${MAX_OWNED_GROUPS} groups.`);

  const id = crypto.randomUUID();
  const now = Date.now();
  const inviteCode = randomCode(8);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO groups (id, name, invite_code, owner_id, created_at) VALUES (?, ?, ?, ?, ?)').bind(
      id,
      name,
      inviteCode,
      user.id,
      now,
    ),
    env.DB.prepare('INSERT INTO group_members (group_id, user_id, joined_at) VALUES (?, ?, ?)').bind(id, user.id, now),
  ]);
  return { id, name, inviteCode, isOwner: true, memberCount: 1 };
}

export function normalizeInviteCode(raw: unknown): string {
  return typeof raw === 'string' ? raw.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
}

export async function joinGroup(env: Env, user: User, rawCode: unknown): Promise<Group> {
  const code = normalizeInviteCode(rawCode);
  const group = await env.DB.prepare(
    `SELECT g.*, (SELECT COUNT(*) FROM group_members x WHERE x.group_id = g.id) AS member_count
     FROM groups g WHERE invite_code = ?`,
  )
    .bind(code)
    .first<GroupRow>();
  if (!group) throw new HttpError(404, 'No group has that invite code.');
  const already = await env.DB.prepare('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?')
    .bind(group.id, user.id)
    .first();
  if (!already) {
    if (group.member_count >= MAX_MEMBERS) throw new HttpError(400, 'This group is full.');
    await env.DB.prepare('INSERT INTO group_members (group_id, user_id, joined_at) VALUES (?, ?, ?)')
      .bind(group.id, user.id, Date.now())
      .run();
    group.member_count++;
  }
  return toGroup(group, user.id);
}

async function requireMember(env: Env, user: User, groupId: string): Promise<GroupRow> {
  const group = await env.DB.prepare(
    `SELECT g.*, (SELECT COUNT(*) FROM group_members x WHERE x.group_id = g.id) AS member_count
     FROM groups g JOIN group_members m ON m.group_id = g.id WHERE g.id = ? AND m.user_id = ?`,
  )
    .bind(groupId, user.id)
    .first<GroupRow>();
  if (!group) throw new HttpError(404, 'Group not found.');
  return group;
}

/** Leaves a group. An owner hands it to the longest-standing member; the last member deletes it. */
export async function leaveGroup(env: Env, user: User, groupId: string) {
  const group = await requireMember(env, user, groupId);
  await env.DB.prepare('DELETE FROM group_members WHERE group_id = ? AND user_id = ?').bind(groupId, user.id).run();
  if (group.owner_id !== user.id) return;
  const next = await env.DB.prepare('SELECT user_id FROM group_members WHERE group_id = ? ORDER BY joined_at LIMIT 1')
    .bind(groupId)
    .first<{ user_id: string }>();
  if (next) {
    await env.DB.prepare('UPDATE groups SET owner_id = ? WHERE id = ?').bind(next.user_id, groupId).run();
  } else {
    await env.DB.prepare('DELETE FROM groups WHERE id = ?').bind(groupId).run();
  }
}

export type Board = 'daily' | 'weekly' | 'alltime';

export interface LeaderboardEntry {
  userId: string;
  name: string;
  isYou: boolean;
  rank: number;
  /** Daily: solve time, and total time including hint and mistake penalties. */
  elapsedMs?: number;
  totalMs?: number;
  mistakes?: number;
  hints?: number;
  /** Weekly / all time. */
  score?: number;
  games?: number;
}

/** Monday 00:00 UTC of the current week. */
export function weekStart(now = Date.now()): number {
  const d = new Date(now);
  const day = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day);
}

export async function leaderboard(
  env: Env,
  user: User,
  groupId: string,
  params: URLSearchParams,
): Promise<{ group: Group; board: Board; entries: LeaderboardEntry[] }> {
  const group = await requireMember(env, user, groupId);
  const board = (params.get('board') ?? 'daily') as Board;
  const levelParam = params.get('level');
  const level = levelParam && (LEVELS as readonly string[]).includes(levelParam) ? (levelParam as Level) : null;
  const name = (r: { display_name: string | null }) => r.display_name ?? 'Player';
  let entries: LeaderboardEntry[];

  if (board === 'daily') {
    const date = params.get('date') ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !level) throw new HttpError(400, 'Daily boards need a date and level.');
    // Ranked by total time: solve time plus the hint and mistake penalties.
    const { results } = await env.DB.prepare(
      `SELECT u.id, u.display_name, g.elapsed_ms, g.mistakes, g.hints,
              g.elapsed_ms + g.hints * ? + g.mistakes * ? AS total_ms
       FROM games g JOIN group_members m ON m.user_id = g.user_id JOIN users u ON u.id = g.user_id
       WHERE m.group_id = ? AND g.daily_date = ? AND g.level = ? AND g.finished_at IS NOT NULL
       ORDER BY total_ms, g.finished_at`,
    )
      .bind(HINT_PENALTY_MS, MISTAKE_PENALTY_MS, groupId, date, level)
      .all<{
        id: string;
        display_name: string | null;
        elapsed_ms: number;
        mistakes: number;
        hints: number;
        total_ms: number;
      }>();
    entries = results.map((r, i) => ({
      userId: r.id,
      name: name(r),
      isYou: r.id === user.id,
      rank: i + 1,
      elapsedMs: r.elapsed_ms,
      totalMs: r.total_ms,
      mistakes: r.mistakes,
      hints: r.hints,
    }));
  } else if (board === 'weekly' || board === 'alltime') {
    const since = board === 'weekly' ? weekStart() : 0;
    const { results } = await env.DB.prepare(
      `SELECT u.id, u.display_name, COALESCE(SUM(g.score), 0) AS score, COUNT(g.id) AS games
       FROM group_members m JOIN users u ON u.id = m.user_id
       LEFT JOIN games g ON g.user_id = m.user_id AND g.finished_at >= ? AND (?2 IS NULL OR g.level = ?2)
       WHERE m.group_id = ?3
       GROUP BY u.id ORDER BY score DESC, games DESC, u.display_name`,
    )
      .bind(since, level, groupId)
      .all<{ id: string; display_name: string | null; score: number; games: number }>();
    let rank = 0;
    let prev = -1;
    entries = results.map((r, i) => {
      if (r.score !== prev) rank = i + 1;
      prev = r.score;
      return { userId: r.id, name: name(r), isYou: r.id === user.id, rank, score: r.score, games: r.games };
    });
  } else {
    throw new HttpError(400, 'Unknown board.');
  }
  return { group: toGroup(group, user.id), board, entries };
}
