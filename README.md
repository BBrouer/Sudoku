# Sudoku

A web-based Sudoku game (installable PWA) with four levels — Novice, Normal,
Experienced, Hard — and a scoreboard. See [SPEC.md](SPEC.md).

## Development

```sh
npm install
npm run dev         # local dev server
npm test            # unit tests (engine + game state)
npm run test:e2e    # browser smoke tests (Playwright)
npm run typecheck
npm run calibrate   # generation speed / technique usage per level
npm run puzzles     # regenerate the bundled offline puzzles
npm run deploy      # build and deploy to Cloudflare (needs CLOUDFLARE_API_TOKEN)
npm run db:migrate  # apply D1 migrations to the live database
npm run seed-daily  # generate and load daily puzzles (see SPEC.md §8)
```

Online features (sign-in, groups, scoreboards) are switched off by default;
build with `VITE_ONLINE=true` to turn them on. With them off the app never
calls the API.

Full stack locally (API + app, local D1, sign-in codes shown instead of emailed):

```sh
npm run build
npx wrangler d1 migrations apply sudoku --local
npx tsx scripts/seed-daily.ts --days 3 --local
VITE_ONLINE=true npm run build && npx wrangler dev --var DEV_LOGIN:true
```

If Playwright's own Chromium isn't installed, set `PLAYWRIGHT_CHROMIUM_PATH` to a
local Chromium binary.

## Layout

- `src/engine` — puzzle engine: solver, logic solver (grading + hints), generator.
- `src/game` — game state (moves, undo/redo, hints), storage, puzzle pool + worker.
- `src/components` — screens and the board; `src/components/ui` — shadcn/ui components.
- `src/data/puzzles.json` — bundled puzzles for first run / offline.
- `src/worker` — Cloudflare Worker API: sign-in, groups, leaderboards, games.
- `src/api` — the app's API client; `src/shared` — scoring shared by both.
- `migrations` — D1 database schema.
- `wrangler.jsonc` — Cloudflare Workers config (API, static assets, D1).
