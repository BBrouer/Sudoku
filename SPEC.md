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
5. **Statistics** — built for learning, from the last 200 finished games on
   this device: progress over the last 10 games vs the 10 before (clean
   solves, hints and mistakes per game); techniques you needed hints for,
   linking to their explanation; best total time per level; recent games
   with a breakdown (hints and their techniques, mistakes, notes, score).
   Later: charts of recent times, clean-solve streaks, next-level suggestion.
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

> **Current setup (decided 2026-11-29): online features are built but switched
> off.** The app runs fully offline and account-free; the build flag
> `VITE_ONLINE=true` turns sign-in, groups and scoreboards back on. With it
> off, the daily puzzle is generated on the device from the date (the same
> on every phone, offline too) and the win screen has a **Share result**
> button that sends a short text with the total time and score. The D1
> database is kept, unused. Cloudflare only hosts the app's files.

### 7.1 What it is
Players see how they rank against others on:
- **Daily Puzzle** — one puzzle per level per day, the same for everyone.
  This is the only truly fair comparison (same puzzle → time is comparable).
- **Weekly / All-time points** — accumulated across all completed games.

### 7.2 Time and scoring
- **Total time** = solve time + **30 s per hint** + **10 s per mistake**.
  Every game counts; best times and the daily ranking use the total time.
- **Score** = base points × speed, where speed = par ÷ total time, kept
  between 0.5 and 2. The win screen shows the full breakdown.

| Level | base | par time |
|---|---|---|
| Novice | 100 | 6 min |
| Normal | 250 | 12 min |
| Experienced | 500 | 20 min |
| Hard | 1000 | 30 min |

Daily boards rank by total time; weekly and all-time boards sum points
(weeks start Monday 00:00 UTC). During play, the penalty so far is shown
next to the timer (mistakes only when mistake checking is on).
**[DECIDE]** Penalties, bases and par times are placeholders to tune after
playtesting (`src/shared/score.ts`).

### 7.3 Who the users are (decided)
- **Email sign-in, no passwords.** The player enters their email and gets a
  message with a 6-digit code and a magic link (both valid 15 minutes,
  single use). The code exists because on iPhone a link opened from Mail
  lands in Safari, while the home-screen app keeps separate cookies.
- **Private groups only**, no public board. Anyone signed in can create a
  group and share its 8-character invite code or a `/join/CODE` link.
- Playing without signing in stays fully possible; scores are then local.

### 7.4 Backend (as built)
- **API**: a Cloudflare Worker (`src/worker`) serving `/api/*`; everything
  else is the app's static assets from the same deploy.
  - `POST /api/auth/request` · `POST /api/auth/verify` (token, or email + code)
    · `POST /api/auth/logout`
  - `GET/PATCH/DELETE /api/me` (account, display name, delete account)
  - `GET/POST /api/groups` · `POST /api/groups/join` ·
    `DELETE /api/groups/:id/membership` ·
    `GET /api/groups/:id/leaderboard?board=daily|weekly|alltime&level=&date=`
  - `GET /api/daily?date=&level=` · `GET /api/daily/status?date=`
  - `POST /api/games` (start) · `POST /api/games/:id/finish`
- **Session**: random ID in an HttpOnly, Secure, SameSite=Lax cookie (90
  days); only SHA-256 hashes of sessions, tokens and codes are stored.
  Writes from other origins are refused (Origin check) and bodies must be JSON.
- **Database (D1)**: `users`, `login_tokens`, `sessions`, `groups`,
  `group_members`, `daily_puzzles`, `games` (`migrations/0001_init.sql`).
- **Daily puzzles**: generated ahead of time with random seeds by
  `npm run seed-daily` and stored in D1 (currently loaded through
  2027-12-30). The API only serves a date within a day of today, so future
  puzzles stay secret. The day follows the player's local date.
- **Checks on results** (cheap enough for the Workers free plan's ~10 ms
  CPU per request, so puzzles are never regenerated on the server):
  - the finished grid must be a valid solution of the givens recorded when
    the game started (daily: the stored puzzle);
  - non-daily givens must have exactly one solution and fit the level's
    given range;
  - the claimed time can't exceed the real time since the server saw the
    start (plus 1 minute slack) and must be at least 20 seconds;
  - hints within the level's limit; one daily result per level per player;
  - sign-in emails limited to 5 per address per hour, 5 code attempts each.
  - Honest caveat: someone determined could still feed a solver's answer
    in slowly. Private groups make this matter much less.
- **Offline**: a game counts only if the server saw it start (so offline
  starts stay local). A result that can't be sent is queued on the device
  and retried when back online. Daily puzzles need a connection to start.

### 7.5 Privacy & safety
- Stored: email, display name, group memberships, game results. No
  analytics or tracking.
- "Delete account" removes all of it; groups the player owned pass to the
  longest-standing member (or are deleted if empty).
- Display names: 1–24 characters with a basic offensive-word filter.
- A privacy policy page is still to do (M5).

## 8. Hosting & Ops (Cloudflare)

- One Worker (`sudoku`) serves the app and `/api/*`, with the D1 database
  `sudoku` bound as `DB`. Free plans for both are enough.
- Live at https://sudoku.berit.workers.dev. Custom domain **[DECIDE]**,
  e.g. `sudoku.brouer.com`.
- **Email**: sent through Resend from `sudoku@brouer.com` (Worker variable
  `MAIL_FROM`). Needs brouer.com verified in Resend (DNS records) and the
  Resend API key stored as the Worker secret `RESEND_API_KEY`.
- **Deploys**: GitHub Actions on push to `main` (needs the
  `CLOUDFLARE_API_TOKEN` repository secret). Schema changes:
  `npm run db:migrate`. Top up daily puzzles before 2027-12-30 with
  `npm run seed-daily -- --from 2027-12-31`.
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

Status: M1–M4 done; live at https://sudoku.berit.workers.dev. Engine in `src/engine` (the Swift `SudokuCore`
package from v1 has been removed). `npm run calibrate` reports generation
speed and technique usage per level.

## 11. Open Questions

1. Scoring formula and par times (§7.2), after some playtesting.
2. Custom domain (e.g. `sudoku.brouer.com`).
3. App name.
