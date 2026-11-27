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
```

If Playwright's own Chromium isn't installed, set `PLAYWRIGHT_CHROMIUM_PATH` to a
local Chromium binary.

## Layout

- `src/engine` — puzzle engine: solver, logic solver (grading + hints), generator.
- `src/game` — game state (moves, undo/redo, hints), storage, puzzle pool + worker.
- `src/components` — screens and the board; `src/components/ui` — shadcn/ui components.
- `src/data/puzzles.json` — bundled puzzles for first run / offline.
- `wrangler.jsonc` — Cloudflare Workers config (static assets).
