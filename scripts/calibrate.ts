// Generates puzzles per level and reports success rate, timing and given counts.
// Usage: npm run calibrate -- [countPerLevel]
import { LEVELS, generate, logicSolve, parseGrid } from '../src/engine';

const count = Number(process.argv[2] ?? 50);
for (const level of LEVELS) {
  const times: number[] = [];
  const givens: number[] = [];
  const techniques = new Map<string, number>();
  let failed = 0;
  for (let seed = 1; seed <= count; seed++) {
    const t0 = performance.now();
    const p = generate(level, seed);
    times.push(performance.now() - t0);
    if (!p) {
      failed++;
      continue;
    }
    givens.push(p.givens.split('').filter((c) => c !== '0').length);
    for (const s of logicSolve(parseGrid(p.givens)).steps) {
      techniques.set(s.technique, (techniques.get(s.technique) ?? 0) + 1);
    }
  }
  times.sort((a, b) => a - b);
  const pct = (q: number) => times[Math.min(times.length - 1, Math.floor(q * times.length))].toFixed(0);
  console.log(
    `${level.padEnd(12)} ok ${count - failed}/${count}  ms p50 ${pct(0.5)} p90 ${pct(0.9)} max ${pct(1)}  ` +
      `givens ${Math.min(...givens)}-${Math.max(...givens)}`,
  );
  console.log('   ', [...techniques].map(([t, n]) => `${t}:${n}`).join(' '));
}
