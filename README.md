# Sudoku

A web-based Sudoku game (installable PWA) with four levels — Novice, Normal,
Experienced, Hard — and a scoreboard. See [SPEC.md](SPEC.md).

## Development

```sh
npm install
npm test            # engine tests
npm run typecheck
npm run calibrate   # generation speed / technique usage per level
```

## Layout

- `src/engine` — puzzle engine: solver, logic solver (grading + hints), generator.
