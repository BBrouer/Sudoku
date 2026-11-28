// API tests against a real local D1 database (Miniflare via wrangler's
// getPlatformProxy). The handler runs in Node, with DEV_LOGIN so sign-in codes
// are returned instead of emailed.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { generate } from '../engine';
import { solve } from '../engine/solver';
import type { Env } from './env';
import worker from './index';

let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;

beforeAll(async () => {
  proxy = await getPlatformProxy<Env>({ configPath: 'wrangler.jsonc', persist: false });
  env = { ...proxy.env, DEV_LOGIN: 'true', MAIL_FROM: 'test@example.com' };
});
afterAll(() => proxy?.dispose());

beforeEach(async () => {
  const schema = readFileSync('migrations/0001_init.sql', 'utf8');
  const drops = ['games', 'daily_puzzles', 'group_members', 'groups', 'sessions', 'login_tokens', 'users'];
  await env.DB.batch(drops.map((t) => env.DB.prepare(`DROP TABLE IF EXISTS ${t}`)));
  const statements = schema
    .replace(/--.*$/gm, '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
  await env.DB.batch(statements.map((s) => env.DB.prepare(s)));
});

const ORIGIN = 'https://sudoku.test';

/** A tiny client keeping one user's cookie. */
function client() {
  let cookie = '';
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await worker.fetch(
      new Request(ORIGIN + path, {
        method,
        headers: {
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
          ...(cookie ? { cookie } : {}),
          origin: ORIGIN,
          ...headers,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
      env,
    );
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: res.status, data: (await res.json()) as any };
  };
  const signIn = async (email: string, displayName?: string) => {
    const { data } = await call('POST', '/api/auth/request', { email });
    const verified = await call('POST', '/api/auth/verify', { email, code: data.dev.code });
    if (displayName) await call('PATCH', '/api/me', { displayName });
    return verified.data.user;
  };
  return { call, signIn };
}

describe('auth', () => {
  it('signs in with a code, creates the user once, and signs out', async () => {
    const a = client();
    expect((await a.call('GET', '/api/me')).data.user).toBeNull();
    const user = await a.signIn('Ann@Example.com');
    expect(user.email).toBe('ann@example.com');
    expect((await a.call('GET', '/api/me')).data.user.id).toBe(user.id);

    const again = await client().signIn('ann@example.com');
    expect(again.id).toBe(user.id);

    await a.call('POST', '/api/auth/logout', {});
    expect((await a.call('GET', '/api/me')).data.user).toBeNull();
  });

  it('signs in with the magic-link token, which works once', async () => {
    const a = client();
    const { data } = await a.call('POST', '/api/auth/request', { email: 'bob@example.com' });
    expect(data.dev.link).toBe(`${ORIGIN}/auth?token=${encodeURIComponent(data.dev.token)}`);
    expect((await a.call('POST', '/api/auth/verify', { token: data.dev.token })).status).toBe(200);
    expect((await client().call('POST', '/api/auth/verify', { token: data.dev.token })).status).toBe(400);
  });

  it('rejects wrong codes and locks after five attempts', async () => {
    const a = client();
    const { data } = await a.call('POST', '/api/auth/request', { email: 'c@example.com' });
    const wrong = data.dev.code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      expect((await a.call('POST', '/api/auth/verify', { email: 'c@example.com', code: wrong })).status).toBe(400);
    }
    const locked = await a.call('POST', '/api/auth/verify', { email: 'c@example.com', code: data.dev.code });
    expect(locked.status).toBe(400);
  });

  it('rate-limits sign-in emails and validates addresses', async () => {
    const a = client();
    expect((await a.call('POST', '/api/auth/request', { email: 'nope' })).status).toBe(400);
    for (let i = 0; i < 5; i++) await a.call('POST', '/api/auth/request', { email: 'd@example.com' });
    expect((await a.call('POST', '/api/auth/request', { email: 'd@example.com' })).status).toBe(429);
  });

  it('does not count failed emails against the limit', async () => {
    const real = env;
    env = { ...real, DEV_LOGIN: undefined, RESEND_API_KEY: undefined };
    try {
      const a = client();
      for (let i = 0; i < 6; i++) {
        expect((await a.call('POST', '/api/auth/request', { email: 'g@example.com' })).status).toBe(503);
      }
      const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM login_tokens').first<{ n: number }>();
      expect(n!.n).toBe(0);
    } finally {
      env = real;
    }
  });

  it('blocks cross-site writes and non-JSON bodies', async () => {
    const a = client();
    const cross = await a.call('POST', '/api/auth/request', { email: 'e@example.com' }, { origin: 'https://evil.test' });
    expect(cross.status).toBe(403);
    const res = await worker.fetch(
      new Request(`${ORIGIN}/api/auth/request`, { method: 'POST', body: 'email=e@example.com' }),
      env,
    );
    expect(res.status).toBe(415);
  });

  it('validates display names', async () => {
    const a = client();
    await a.signIn('f@example.com');
    expect((await a.call('PATCH', '/api/me', { displayName: '' })).status).toBe(400);
    expect((await a.call('PATCH', '/api/me', { displayName: 'x'.repeat(25) })).status).toBe(400);
    expect((await a.call('PATCH', '/api/me', { displayName: '  Berit  ' })).data.user.displayName).toBe('Berit');
  });

  it('requires sign-in for everything else', async () => {
    expect((await client().call('GET', '/api/groups')).status).toBe(401);
  });
});

describe('groups', () => {
  it('creates, joins by code, lists and leaves; ownership passes on', async () => {
    const ann = client();
    const bob = client();
    await ann.signIn('ann@example.com', 'Ann');
    await bob.signIn('bob@example.com', 'Bob');

    const { data } = await ann.call('POST', '/api/groups', { name: 'Family' });
    const group = data.group;
    expect(group.inviteCode).toMatch(/^[A-Z2-9]{8}$/);

    const joined = await bob.call('POST', '/api/groups/join', { code: group.inviteCode.toLowerCase() });
    expect(joined.data.group).toMatchObject({ id: group.id, isOwner: false, memberCount: 2 });
    expect((await bob.call('POST', '/api/groups/join', { code: group.inviteCode })).data.group.memberCount).toBe(2);
    expect((await bob.call('POST', '/api/groups/join', { code: 'NOPE' })).status).toBe(404);

    await ann.call('DELETE', `/api/groups/${group.id}/membership`);
    const bobs = (await bob.call('GET', '/api/groups')).data.groups;
    expect(bobs).toEqual([expect.objectContaining({ id: group.id, isOwner: true, memberCount: 1 })]);
    expect((await ann.call('GET', `/api/groups/${group.id}/leaderboard?board=alltime`)).status).toBe(404);
  });
});

describe('games and leaderboards', () => {
  const puzzle = generate('normal', 5)!;
  const solution = solve(Array.from(puzzle.givens, Number))!;
  const solutionText = Array.from(solution).join('');

  /** Pretends the game started `ms` ago. */
  const backdate = (gameId: string, ms: number) =>
    env.DB.prepare('UPDATE games SET started_at = started_at - ? WHERE id = ?').bind(ms, gameId).run();

  it('scores a valid finished game and rejects bad submissions', async () => {
    const a = client();
    await a.signIn('ann@example.com', 'Ann');
    const start = await a.call('POST', '/api/games', { level: 'normal', puzzleId: puzzle.id, givens: puzzle.givens });
    expect(start.status).toBe(201);
    const { gameId } = start.data;
    const finish = (body: object) => a.call('POST', `/api/games/${gameId}/finish`, body);

    const wrongGrid = solutionText.replace(/^(\d)(\d)/, '$2$1');
    expect((await finish({ grid: wrongGrid, elapsedMs: 600_000, mistakes: 0, hints: 0 })).status).toBe(400);
    // Claims 10 minutes, but the server only saw the start a moment ago.
    expect((await finish({ grid: solutionText, elapsedMs: 600_000, mistakes: 0, hints: 0 })).status).toBe(400);

    await backdate(gameId, 11 * 60_000);
    // 10:00 + one mistake (10 s) = 10:10 against Normal's 12:00 par.
    const ok = await finish({ grid: solutionText, elapsedMs: 600_000, mistakes: 1, hints: 0 });
    expect(ok.data.score).toBe(Math.round((250 * 720) / 610));
    expect((await finish({ grid: solutionText, elapsedMs: 600_000, mistakes: 1, hints: 0 })).status).toBe(409);
  });

  it('rejects puzzles whose given count does not match the level', async () => {
    const a = client();
    await a.signIn('ann@example.com');
    const res = await a.call('POST', '/api/games', { level: 'hard', puzzleId: puzzle.id, givens: puzzle.givens });
    expect(res.status).toBe(400);
  });

  it('runs the daily puzzle once per player and ranks the group', async () => {
    const today = new Date().toISOString().slice(0, 10);
    await env.DB.prepare('INSERT INTO daily_puzzles (date, level, givens, solution) VALUES (?, ?, ?, ?)')
      .bind(today, 'normal', puzzle.givens, solutionText)
      .run();
    const ann = client();
    const bob = client();
    const cat = client();
    await ann.signIn('ann@example.com', 'Ann');
    await bob.signIn('bob@example.com', 'Bob');
    await cat.signIn('cat@example.com', 'Cat');
    const { group } = (await ann.call('POST', '/api/groups', { name: 'Family' })).data;
    await bob.call('POST', '/api/groups/join', { code: group.inviteCode });
    await cat.call('POST', '/api/groups/join', { code: group.inviteCode });

    const daily = await ann.call('GET', `/api/daily?date=${today}&level=normal`);
    expect(daily.data).toMatchObject({ givens: puzzle.givens, finished: false });
    expect(daily.data.solution).toBeUndefined();
    expect((await ann.call('GET', '/api/daily?date=2001-01-01&level=normal')).status).toBe(400);

    const play = async (c: ReturnType<typeof client>, elapsedMs: number, hints: number) => {
      const { gameId } = (await c.call('POST', '/api/games', { level: 'normal', givens: puzzle.givens, daily: today }))
        .data;
      await backdate(gameId, elapsedMs);
      return c.call('POST', `/api/games/${gameId}/finish`, { grid: solutionText, elapsedMs, mistakes: 0, hints });
    };
    await play(ann, 500_000, 0);
    await play(bob, 400_000, 0);
    await play(cat, 380_000, 1); // + 30 s for the hint = 6:50, just behind Bob
    // Starting the same daily again is refused.
    const again = await ann.call('POST', '/api/games', { level: 'normal', givens: puzzle.givens, daily: today });
    expect(again.status).toBe(409);
    expect((await ann.call('GET', `/api/daily/status?date=${today}`)).data.finished).toEqual(['normal']);

    const board = (await ann.call('GET', `/api/groups/${group.id}/leaderboard?board=daily&date=${today}&level=normal`))
      .data.entries;
    expect(board.map((e: any) => [e.name, e.rank, e.totalMs])).toEqual([
      ['Bob', 1, 400_000],
      ['Cat', 2, 410_000],
      ['Ann', 3, 500_000],
    ]);
    expect(board[2].isYou).toBe(true);

    const weekly = (await bob.call('GET', `/api/groups/${group.id}/leaderboard?board=weekly`)).data.entries;
    expect(weekly[0]).toMatchObject({ name: 'Bob', rank: 1, games: 1 });
    // Points = 250 × par 12:00 / total time: Bob 450, Cat 439, Ann 360.
    expect(weekly.map((e: any) => [e.name, e.score])).toEqual([
      ['Bob', 450],
      ['Cat', Math.round((250 * 720) / 410)],
      ['Ann', Math.round((250 * 720) / 500)],
    ]);
  });

  it('deleting an account removes its data and hands groups on', async () => {
    const ann = client();
    const bob = client();
    await ann.signIn('ann@example.com', 'Ann');
    await bob.signIn('bob@example.com', 'Bob');
    const { group } = (await ann.call('POST', '/api/groups', { name: 'Family' })).data;
    await bob.call('POST', '/api/groups/join', { code: group.inviteCode });
    expect((await ann.call('DELETE', '/api/me')).status).toBe(200);
    expect((await ann.call('GET', '/api/me')).data.user).toBeNull();
    const groups = (await bob.call('GET', '/api/groups')).data.groups;
    expect(groups[0]).toMatchObject({ isOwner: true, memberCount: 1 });
    const users = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>();
    expect(users!.n).toBe(1);
  });
});
