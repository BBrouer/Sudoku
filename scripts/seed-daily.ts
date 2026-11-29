// Generates daily puzzles and loads them into D1. Seeds are random, and the
// SQL goes to a temp file rather than the repo, so upcoming puzzles stay secret.
// Existing dates are left alone, so re-running only fills gaps.
//
// Usage: npm run seed-daily -- [--days 400] [--from 2026-12-01] [--local]
import { execFileSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LEVELS, generate } from '../src/engine';

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const days = Number(arg('days') ?? 400);
const from = arg('from') ?? new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const target = process.argv.includes('--local') ? '--local' : '--remote';

const rows: string[] = [];
const start = Date.parse(`${from}T00:00:00Z`);
for (let d = 0; d < days; d++) {
  const date = new Date(start + d * 86_400_000).toISOString().slice(0, 10);
  for (const level of LEVELS) {
    const p = generate(level, randomInt(2 ** 32))!;
    rows.push(`('${date}','${level}','${p.givens}','${p.solution}')`);
  }
  if (d % 25 === 0) console.log(`generated through ${date}`);
}

const dir = mkdtempSync(join(tmpdir(), 'sudoku-daily-'));
const file = join(dir, 'daily.sql');
const chunks: string[] = [];
for (let i = 0; i < rows.length; i += 200) {
  chunks.push(`INSERT OR IGNORE INTO daily_puzzles (date, level, givens, solution) VALUES\n${rows.slice(i, i + 200).join(',\n')};`);
}
writeFileSync(file, chunks.join('\n'));
try {
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'sudoku', target, '--yes', `--file=${file}`], { stdio: 'inherit' });
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(`loaded ${days} days × ${LEVELS.length} levels from ${from}`);
