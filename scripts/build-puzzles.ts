// Regenerates src/data/puzzles.json: the bundled puzzles used on first run and
// offline before the background generator has filled the pool.
// Usage: npm run puzzles
import { writeFileSync } from 'node:fs';
import { LEVELS, type Level, type Puzzle, generate } from '../src/engine';

const PER_LEVEL = 30;
const out = {} as Record<Level, Puzzle[]>;
for (const level of LEVELS) {
  out[level] = Array.from({ length: PER_LEVEL }, (_, i) => generate(level, 1_000_000 + i)!);
}
writeFileSync(new URL('../src/data/puzzles.json', import.meta.url), JSON.stringify(out) + '\n');
console.log(`wrote ${PER_LEVEL} puzzles per level`);
