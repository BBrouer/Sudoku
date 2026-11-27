// Passwordless sign-in. A request emails a magic link plus a 6-digit code; the
// code exists because a link opened from Mail lands in Safari, while an app
// added to the iPhone home screen has its own separate cookie storage.

import type { Env } from './env';
import { HttpError, getCookie, randomToken, sha256 } from './http';

const TOKEN_TTL_MS = 15 * 60_000;
const SESSION_TTL_MS = 90 * 24 * 60 * 60_000;
const MAX_REQUESTS_PER_HOUR = 5;
const MAX_CODE_ATTEMPTS = 5;
const COOKIE = 'sid';

export interface User {
  id: string;
  email: string;
  displayName: string | null;
}

interface UserRow {
  id: string;
  email: string;
  display_name: string | null;
}

const toUser = (r: UserRow): User => ({ id: r.id, email: r.email, displayName: r.display_name });

export function normalizeEmail(raw: unknown): string {
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'Please enter a valid email address.');
  }
  return email;
}

function randomDigits(n: number): string {
  const values = crypto.getRandomValues(new Uint32Array(n));
  return Array.from(values, (v) => String(v % 10)).join('');
}

/** Creates a sign-in token and sends it. In dev mode, returns it instead of emailing. */
export async function requestLogin(env: Env, rawEmail: unknown, origin: string) {
  const email = normalizeEmail(rawEmail);
  const now = Date.now();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM login_tokens WHERE email = ? AND created_at > ?')
    .bind(email, now - 60 * 60_000)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= MAX_REQUESTS_PER_HOUR) {
    throw new HttpError(429, 'Too many sign-in emails. Please try again in an hour.');
  }

  const token = randomToken();
  const tokenHash = await sha256(token);
  const code = randomDigits(6);
  await env.DB.prepare(
    'INSERT INTO login_tokens (token_hash, email, code_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(tokenHash, email, await sha256(`${email}:${code}`), now, now + TOKEN_TTL_MS)
    .run();

  const link = `${origin}/auth?token=${encodeURIComponent(token)}`;
  if (env.DEV_LOGIN === 'true') return { ok: true, dev: { token, code, link } };
  try {
    await sendLoginEmail(env, email, code, link);
  } catch (e) {
    // An email that never went out shouldn't count against the hourly limit.
    await env.DB.prepare('DELETE FROM login_tokens WHERE token_hash = ?').bind(tokenHash).run();
    throw e;
  }
  return { ok: true };
}

async function sendLoginEmail(env: Env, email: string, code: string, link: string) {
  if (!env.RESEND_API_KEY) throw new HttpError(503, 'Email sign-in is not set up yet.');
  const text = [
    `Your Sudoku sign-in code is ${code}`,
    '',
    `Or open this link to sign in: ${link}`,
    '',
    'The code and link expire in 15 minutes. If you did not ask to sign in, ignore this email.',
  ].join('\n');
  const html = `<div style="font-family:system-ui,sans-serif;max-width:420px">
<p>Your Sudoku sign-in code is</p>
<p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:8px 0">${code}</p>
<p><a href="${link}" style="display:inline-block;background:#171717;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Sign in to Sudoku</a></p>
<p style="color:#666;font-size:13px">The code and link expire in 15 minutes. If you did not ask to sign in, ignore this email.</p>
</div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM, to: email, subject: `Sudoku sign-in code: ${code}`, text, html }),
  });
  if (!res.ok) {
    console.error('Resend error', res.status, await res.text());
    throw new HttpError(502, 'Could not send the email. Please try again.');
  }
}

interface TokenRow {
  token_hash: string;
  email: string;
  code_hash: string;
  attempts: number;
}

/** Exchanges a magic-link token, or an email + code, for a session. */
export async function verifyLogin(env: Env, body: { token?: unknown; email?: unknown; code?: unknown }) {
  const now = Date.now();
  let row: TokenRow | null;
  if (typeof body.token === 'string') {
    row = await env.DB.prepare(
      'SELECT * FROM login_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?',
    )
      .bind(await sha256(body.token), now)
      .first<TokenRow>();
    if (!row) throw new HttpError(400, 'This sign-in link has expired or was already used.');
  } else {
    const email = normalizeEmail(body.email);
    const code = typeof body.code === 'string' ? body.code.replace(/\s/g, '') : '';
    row = await env.DB.prepare(
      'SELECT * FROM login_tokens WHERE email = ? AND used_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 1',
    )
      .bind(email, now)
      .first<TokenRow>();
    if (!row || row.attempts >= MAX_CODE_ATTEMPTS) {
      throw new HttpError(400, 'This code has expired. Please request a new one.');
    }
    if ((await sha256(`${email}:${code}`)) !== row.code_hash) {
      await env.DB.prepare('UPDATE login_tokens SET attempts = attempts + 1 WHERE token_hash = ?')
        .bind(row.token_hash)
        .run();
      throw new HttpError(400, 'That code is not right.');
    }
  }

  await env.DB.prepare('UPDATE login_tokens SET used_at = ? WHERE token_hash = ?').bind(now, row.token_hash).run();
  await env.DB.prepare('INSERT OR IGNORE INTO users (id, email, created_at) VALUES (?, ?, ?)')
    .bind(crypto.randomUUID(), row.email, now)
    .run();
  const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(row.email).first<UserRow>();

  const sessionId = randomToken();
  await env.DB.prepare('INSERT INTO sessions (id_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(sessionId), user!.id, now, now + SESSION_TTL_MS)
    .run();
  return { user: toUser(user!), cookie: sessionCookie(sessionId, SESSION_TTL_MS / 1000) };
}

function sessionCookie(value: string, maxAgeSeconds: number): string {
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

export const clearedCookie = () => sessionCookie('', 0);

export async function currentUser(env: Env, request: Request): Promise<User | null> {
  const sid = getCookie(request, COOKIE);
  if (!sid) return null;
  const row = await env.DB.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id_hash = ? AND s.expires_at > ?`,
  )
    .bind(await sha256(sid), Date.now())
    .first<UserRow>();
  return row ? toUser(row) : null;
}

export async function requireUser(env: Env, request: Request): Promise<User> {
  const user = await currentUser(env, request);
  if (!user) throw new HttpError(401, 'Please sign in.');
  return user;
}

export async function logout(env: Env, request: Request) {
  const sid = getCookie(request, COOKIE);
  if (sid) await env.DB.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(await sha256(sid)).run();
}

// A short list is enough for private groups; it only stops the obvious.
const BLOCKED_WORDS = ['fuck', 'shit', 'cunt', 'nigger', 'faggot', 'bitch', 'whore'];

export function validateDisplayName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 1 || name.length > 24) throw new HttpError(400, 'Names must be 1 to 24 characters.');
  const lower = name.toLowerCase();
  if (BLOCKED_WORDS.some((w) => lower.includes(w))) throw new HttpError(400, 'Please choose another name.');
  return name;
}

export async function setDisplayName(env: Env, user: User, raw: unknown): Promise<User> {
  const displayName = validateDisplayName(raw);
  await env.DB.prepare('UPDATE users SET display_name = ? WHERE id = ?').bind(displayName, user.id).run();
  return { ...user, displayName };
}

/** Deletes the account and its data; groups it owned pass to the longest-standing member. */
export async function deleteAccount(env: Env, user: User) {
  const owned = await env.DB.prepare('SELECT id FROM groups WHERE owner_id = ?').bind(user.id).all<{ id: string }>();
  for (const { id } of owned.results) {
    const next = await env.DB.prepare(
      'SELECT user_id FROM group_members WHERE group_id = ? AND user_id != ? ORDER BY joined_at LIMIT 1',
    )
      .bind(id, user.id)
      .first<{ user_id: string }>();
    if (next) {
      await env.DB.prepare('UPDATE groups SET owner_id = ? WHERE id = ?').bind(next.user_id, id).run();
    } else {
      await env.DB.prepare('DELETE FROM group_members WHERE group_id = ?').bind(id).run();
      await env.DB.prepare('DELETE FROM groups WHERE id = ?').bind(id).run();
    }
  }
  await env.DB.batch([
    env.DB.prepare('DELETE FROM group_members WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM games WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM login_tokens WHERE email = ?').bind(user.email),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id),
  ]);
}
