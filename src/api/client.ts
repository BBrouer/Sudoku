// Typed client for the scoreboard API (src/worker).

import type { Level } from '@/engine';

export interface User {
  id: string;
  email: string;
  displayName: string | null;
}

export interface Group {
  id: string;
  name: string;
  inviteCode: string;
  isOwner: boolean;
  memberCount: number;
}

export type Board = 'daily' | 'weekly' | 'alltime';

export interface LeaderboardEntry {
  userId: string;
  name: string;
  isYou: boolean;
  rank: number;
  elapsedMs?: number;
  totalMs?: number;
  mistakes?: number;
  hints?: number;
  score?: number;
  games?: number;
}

export interface Me {
  user: User | null;
  groups: Group[];
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** True when the request never reached the server (offline etc.), so it can be retried. */
export const isNetworkError = (e: unknown) => !(e instanceof ApiError);

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`);
  return data;
}

export interface FinishBody {
  grid: string;
  elapsedMs: number;
  mistakes: number;
  hints: number;
}

export const api = {
  me: () => request<Me>('GET', '/me'),
  requestLogin: (email: string) => request<{ ok: true; dev?: { code: string; token: string } }>('POST', '/auth/request', { email }),
  verifyCode: (email: string, code: string) => request<Me>('POST', '/auth/verify', { email, code }),
  verifyToken: (token: string) => request<Me>('POST', '/auth/verify', { token }),
  logout: () => request<{ ok: true }>('POST', '/auth/logout', {}),
  setDisplayName: (displayName: string) => request<{ user: User }>('PATCH', '/me', { displayName }),
  deleteAccount: () => request<{ ok: true }>('DELETE', '/me'),
  createGroup: (name: string) => request<{ group: Group }>('POST', '/groups', { name }),
  joinGroup: (code: string) => request<{ group: Group }>('POST', '/groups/join', { code }),
  leaveGroup: (id: string) => request<{ ok: true }>('DELETE', `/groups/${id}/membership`),
  leaderboard: (id: string, params: { board: Board; level?: Level; date?: string }) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
    return request<{ group: Group; board: Board; entries: LeaderboardEntry[] }>('GET', `/groups/${id}/leaderboard?${q}`);
  },
  daily: (date: string, level: Level) =>
    request<{ id: string; date: string; level: Level; givens: string; finished: boolean }>(
      'GET',
      `/daily?date=${date}&level=${level}`,
    ),
  dailyStatus: (date: string) => request<{ date: string; finished: Level[] }>('GET', `/daily/status?date=${date}`),
  startGame: (body: { level: Level; puzzleId: string; givens: string; daily?: string }) =>
    request<{ gameId: string; startedAt: number }>('POST', '/games', body),
  finishGame: (gameId: string, body: FinishBody) => request<{ score: number }>('POST', `/games/${gameId}/finish`, body),
};
