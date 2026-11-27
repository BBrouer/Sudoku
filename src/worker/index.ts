// Cloudflare Worker: the scoreboard API under /api/*. Everything else is the
// app itself, served from static assets (see wrangler.jsonc).

import {
  clearedCookie,
  currentUser,
  deleteAccount,
  logout,
  requestLogin,
  requireUser,
  setDisplayName,
  verifyLogin,
} from './auth';
import type { Env } from './env';
import { dailyStatus, finishGame, getDaily, startGame } from './games';
import { createGroup, joinGroup, leaderboard, leaveGroup, listGroups } from './groups';
import { HttpError, json, readJson } from './http';

type Body = Record<string, unknown>;

export async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = request.method;

  // Browsers send Origin on cross-site writes; reject those (CSRF). Together
  // with SameSite=Lax cookies and JSON-only bodies this blocks forged requests.
  if (method !== 'GET' && method !== 'HEAD') {
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) throw new HttpError(403, 'Cross-site request blocked.');
  }

  const route = (m: string, pattern: RegExp) => (method === m ? pattern.exec(path) : null);
  let match: RegExpExecArray | null;

  if (route('POST', /^\/api\/auth\/request$/)) {
    const body = await readJson<Body>(request);
    return json(await requestLogin(env, body.email, url.origin));
  }
  if (route('POST', /^\/api\/auth\/verify$/)) {
    const { user, cookie } = await verifyLogin(env, await readJson<Body>(request));
    return json({ user, groups: await listGroups(env, user) }, { headers: { 'set-cookie': cookie } });
  }
  if (route('POST', /^\/api\/auth\/logout$/)) {
    await logout(env, request);
    return json({ ok: true }, { headers: { 'set-cookie': clearedCookie() } });
  }
  if (route('GET', /^\/api\/me$/)) {
    const user = await currentUser(env, request);
    return json(user ? { user, groups: await listGroups(env, user) } : { user: null, groups: [] });
  }

  const user = await requireUser(env, request);

  if (route('PATCH', /^\/api\/me$/)) {
    const body = await readJson<Body>(request);
    return json({ user: await setDisplayName(env, user, body.displayName) });
  }
  if (route('DELETE', /^\/api\/me$/)) {
    await deleteAccount(env, user);
    return json({ ok: true }, { headers: { 'set-cookie': clearedCookie() } });
  }
  if (route('GET', /^\/api\/groups$/)) return json({ groups: await listGroups(env, user) });
  if (route('POST', /^\/api\/groups$/)) {
    const body = await readJson<Body>(request);
    return json({ group: await createGroup(env, user, body.name) }, { status: 201 });
  }
  if (route('POST', /^\/api\/groups\/join$/)) {
    const body = await readJson<Body>(request);
    return json({ group: await joinGroup(env, user, body.code) });
  }
  if ((match = route('DELETE', /^\/api\/groups\/([\w-]+)\/membership$/))) {
    await leaveGroup(env, user, match[1]);
    return json({ ok: true });
  }
  if ((match = route('GET', /^\/api\/groups\/([\w-]+)\/leaderboard$/))) {
    return json(await leaderboard(env, user, match[1], url.searchParams));
  }
  if (route('GET', /^\/api\/daily$/)) {
    return json(await getDaily(env, user, url.searchParams.get('date'), url.searchParams.get('level')));
  }
  if (route('GET', /^\/api\/daily\/status$/)) {
    return json(await dailyStatus(env, user, url.searchParams.get('date')));
  }
  if (route('POST', /^\/api\/games$/)) {
    return json(await startGame(env, user, await readJson<Body>(request)), { status: 201 });
  }
  if ((match = route('POST', /^\/api\/games\/([\w-]+)\/finish$/))) {
    return json(await finishGame(env, user, match[1], await readJson<Body>(request)));
  }
  throw new HttpError(404, 'Not found.');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
    }
    try {
      return await handleApi(request, env);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, { status: e.status });
      console.error(e);
      return json({ error: 'Something went wrong.' }, { status: 500 });
    }
  },
} satisfies ExportedHandler<Env>;
