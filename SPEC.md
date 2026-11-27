# Sudoku (Web) — Product & Technical Spec

Status: **Draft v2 — web app, replaces the iPhone-native v1. For review before building.**
Items marked **[DECIDE]** are open questions with a recommended default.

## 1. Goals

A clean, fast Sudoku game that runs in any modern browser — iPhone, Android,
Mac, Windows — and can be installed to the home screen as an app (PWA).
Four difficulty levels: **Novice, Normal, Experienced, Hard**. Every puzzle has
exactly one solution and is solvable by logic alone (no guessing).
A **scoreboard** lets players compare results.

Non-goals (v1): native App Store / Play Store apps (possible later via a
wrapper such as Capacitor), real-time multiplayer, ads, payments.

## 2. Platform & Stack

| Concern | Choice |
|---|---|
| Language | TypeScript (strict) |
| UI | React + Vite |
| Styling / components | Tailwind CSS + shadcn/ui (menus, dialogs, settings, stats); custom board & number pad |
| Engine | Pure TypeScript module (`src/engine`), no DOM dependencies, runs in a Web Worker |
| Offline / install | PWA: service worker + web app manifest (vite-plugin-pwa) |
| Local storage | IndexedDB for the current game, settings, local stats, pending score submissions |
| Hosting | **Cloudflare Workers with static assets** (serves the app *and* the API from one deploy) |
| Backend (scoreboard) | Cloudflare Worker API + **Cloudflare D1** (SQLite) |
| Tests | Vitest (engine + API), Playwright (smoke test on a mobile viewport) |
| CI / deploy | GitHub Actions → `wrangler deploy` on push to `main`; preview deploys for branches |

Browser support: last two versions of Safari (iOS/macOS), Chrome, Firefox, Edge.

## 3. Difficulty Levels

Difficulty = **hardest solving technique required** + **number of givens**.
The generator grades each puzzle with a human-style logic solver.

| Level | Givens | Techniques required (cumulative) |
|---|---|---|
| Novice | 40–45 | Naked single, hidden single |
| Normal | 32–39 | + Naked/hidden pairs, pointing pairs / box-line reduction |
| Experienced | 27–31 | + Naked/hidden triples, X-Wing |
| Hard | 22–26 | + Swordfish, XY-Wing, simple colouring (no trial-and-error) |

Ranges will be calibrated on ≥1000 generated puzzles per level.

## 4. Core Gameplay

- 9×9 grid; tap a cell, tap a digit. Physical keyboard supported on desktop
  (arrows to move, 1–9 to enter, N for notes, Backspace to erase, Ctrl/Cmd+Z undo).
- **Pencil notes**, **Erase**, unlimited **Undo / Redo**.
- **Hint**: names the technique and highlights the cells; second tap fills
  the value. Unlimited on Novice/Normal, 3 per game on Experienced/Hard.
- **Pause** hides the grid and stops the timer; auto-pause when the tab is hidden.
- **Mistake checking**: *Instant* (flag + count, default) or *Off*.
  Mistakes are informational — no game-over.
- **Highlighting** (each toggleable): row/column/box, same digit, conflicts;
  number-pad digits disabled once all nine are placed.
- Completion screen: time, mistakes, hints, score (§7), personal best,
  and rank if submitted to the scoreboard.

## 5. Screens

1. **Home** — Continue, four level buttons, Daily Puzzle, Scoreboard, Stats, Settings.
2. **Game** — top bar (back, level, timer, pause), board, tools
   (Undo, Erase, Notes, Hint), number pad.
3. **Pause** (dialog) and **Win** (dialog / bottom sheet on phones).
4. **Scoreboard** — tabs: Daily, This week, All time; filter by level;
   your own row pinned.
5. **Stats** — per level: played, won, win %, best/average time, streaks.
6. **Profile** — display name, avatar colour, sign in/out, delete account.
7. **Settings** — theme (System/Light/Dark), timer visibility, mistake
   checking, vibrate on mistakes (Android), highlights (row/column/box, same
   number, duplicates), automatic note removal. How to play is its own screen.
   Sound effects and a left-handed layout were dropped: the full-width
   number pad already suits both hands, and sound is rarely wanted for Sudoku.

## 6. Puzzle Engine (`src/engine`)

Same design as before, ported to TypeScript:

1. **Backtracking solver** with bitmask candidates + fewest-candidates-first;
   `countSolutions(limit = 2)` proves uniqueness.
2. **Logic solver**: techniques in increasing difficulty, records each step
   → used for grading *and* hint text.
3. **Generator**: shuffled base grid → remove 180°-symmetric pairs while
   unique → grade → retry until the target level is hit.
4. **Seeded RNG** (SplitMix64 via `BigInt` or a 32-bit equivalent such as
   sfc32/mulberry32) — a puzzle is fully reproducible from `(engineVersion, level, seed)`.
5. **Pool**: a generator Web Worker keeps ~5 puzzles per level ready in
   IndexedDB; a bundled JSON of ~50 per level is the offline/first-run fallback.

Targets: New Game < 300 ms; Hard generation < 3 s on a mid-range phone, off
the main thread.

## 7. Scoreboard

### 7.1 What it is
Players see how they rank against others on:
- **Daily Puzzle** — one puzzle per level per day, the same for everyone.
  This is the only truly fair comparison (same puzzle → time is comparable).
- **Weekly / All-time points** — accumulated across all completed games.

### 7.2 Scoring
`score = base[level] × timeFactor − 50×hintsUsed − 10×mistakes`, minimum 0.

| Level | base | par time |
|---|---|---|
| Novice | 100 | 6 min |
| Normal | 250 | 12 min |
| Experienced | 500 | 20 min |
| Hard | 1000 | 30 min |

`timeFactor = clamp(par / time, 0.5, 2.0)`. Daily leaderboard ranks by
time (ties → fewer mistakes), with hints disqualifying from the daily ranking.
**[DECIDE]** Numbers are placeholders to tune after playtesting.

### 7.3 Who the "users" are — **[DECIDE]**
| Option | How it works | Effort | Notes |
|---|---|---|---|
| **A. Nickname only** | Pick a name; device gets a secret token | Low | Lose the token (clear browser data, new phone) → lose the identity. Names can be impersonated. |
| **B. Sign-in (recommended)** | Email magic link and/or "Sign in with Google / Apple" | Medium | Same player across phone + laptop; stats backed up to the server; needs an email-sending service and OAuth app registrations. |
| **C. Private groups** | Either A or B, plus invite codes for family/friends boards | +Low on top | Keeps the board among people you know; avoids moderating a public board. |

Recommended: **B + C** — sign in once, play on any device, and create a
private group (e.g. "Family") alongside an optional global board.
Playing without signing in stays possible; scores are then local only.

### 7.4 Backend requirements
- **API** (Cloudflare Worker, same deploy as the app):
  - `POST /api/auth/*` — sign-in flows, session cookie (HttpOnly, Secure, SameSite=Lax).
  - `GET  /api/daily/:date/:level` — the daily seed.
  - `POST /api/games/start` → server-signed ticket `{puzzleId, startedAt}`.
  - `POST /api/games/finish` — submit the final grid + ticket + client stats.
  - `GET  /api/leaderboard?board=daily|weekly|alltime&level=&group=`
  - `POST /api/groups`, `POST /api/groups/:code/join`, `DELETE /api/me`.
- **Database (D1)**: `users`, `sessions`, `groups`, `group_members`,
  `games` (user, level, puzzle id/seed, started_at, finished_at, time,
  mistakes, hints, score), indexes for leaderboard queries.
- **Validation / anti-cheat** (good-enough, not bullet-proof):
  - Server regenerates the puzzle from its seed and checks the submitted
    grid is the correct solution.
  - Time is bounded by the server-issued start ticket (can't claim a time
    shorter than finish − start), and implausibly fast solves are flagged.
  - Rate limiting per user/IP; one daily submission per level per user.
  - Daily seeds are only revealed on the day.
  - Honest caveat: a determined cheater can still run a solver; private
    groups make this matter much less.
- **Offline**: finished games are queued in IndexedDB and submitted when
  back online (daily entries only count if started via a server ticket).
- **Engine versioning**: the server and client must generate identical
  puzzles from a seed, so the engine is shared code and puzzles store
  `engineVersion`.

### 7.5 Privacy & safety
- Store the minimum: display name, email (if option B), game results.
- Privacy policy page; "Delete my account and data" in Profile (GDPR).
- Display-name filter for offensive words; report/hide on public boards.
- No third-party analytics or tracking in v1.

## 8. Hosting & Ops (Cloudflare)

- One Cloudflare Worker serves static assets + `/api/*`; D1 database bound to it.
- Free plan is enough to start (Workers free tier, D1 free tier).
- Custom domain **[DECIDE]** (e.g. `sudoku.<yourdomain>`), or the free
  `*.workers.dev` URL to begin with.
- Needed from you: a Cloudflare account, an API token stored as a GitHub
  Actions secret, and (for option B) an email provider API key and
  Google/Apple OAuth credentials, entered as Worker secrets — never in the repo.
- Backups: D1 Time Travel (point-in-time restore).

## 9. Design

- shadcn/ui on a neutral palette; one accent colour per level
  (green / blue / orange / red) used on badges only.
- Custom high-contrast board: thick box borders, notes in a 3×3 mini-grid,
  clear states for selected / peer / same-digit / conflict / given.
- Touch targets ≥ 44 px tall; number pad within thumb reach.
- System font stack (nothing to download); light/dark via CSS variables.
- Accessible: keyboard play, ARIA labels per cell, respects reduced motion.
- Note: iPhone Safari has no vibration API, so haptics are Android-only.

## 10. Milestones

1. **M1 – Engine**: TS solver, generator, logic solver + grading, tests,
   level calibration.
2. **M2 – Playable app**: Home, Game, notes, undo/redo, autosave, Win,
   PWA offline, deployed to Cloudflare.
3. **M3 – Polish**: hints, highlights, settings, local stats, dark mode,
   accessibility, How to play.
4. **M4 – Scoreboard**: D1 schema, auth, daily puzzle, submission +
   validation, leaderboards, groups, profile & account deletion.
5. **M5 – Launch**: custom domain, privacy policy, icons, playtest tuning.

Status: M1–M3 done; live at https://sudoku.berit.workers.dev. Engine in `src/engine` (the Swift `SudokuCore`
package from v1 has been removed). `npm run calibrate` reports generation
speed and technique usage per level.

## 11. Open Questions

1. Scoreboard identity: A nickname / **B sign-in (rec.)** / C private groups (rec. with B).
2. Public global board, private groups only, or both?
3. Sign-in methods: email magic link, Google, Apple (Apple needs a paid
   Apple Developer account).
4. Scoring formula and par times (§7.2).
5. Domain name.
6. App name.
