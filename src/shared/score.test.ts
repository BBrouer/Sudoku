import { describe, expect, it } from 'vitest';
import { computeScore, scoreBreakdown, totalTime } from './score';

describe('scoring', () => {
  it('adds 30 s per hint and 10 s per mistake', () => {
    expect(totalTime(300_000, 3, 2)).toBe(300_000 + 60_000 + 30_000);
  });

  it('scores base × speed against par, using the total time', () => {
    // Normal: base 250, par 12 min. 8 min + 2 hints + 3 mistakes = 9:30.
    const b = scoreBreakdown('normal', 480_000, 3, 2);
    expect(b).toMatchObject({ hintPenaltyMs: 60_000, mistakePenaltyMs: 30_000, totalMs: 570_000, base: 250 });
    expect(b.speed).toBeCloseTo(720 / 570);
    expect(b.score).toBe(Math.round((250 * 720) / 570));
  });

  it('keeps speed between 0.5 and 2', () => {
    expect(computeScore('hard', 60_000, 0, 0)).toBe(2000);
    expect(computeScore('novice', 3_600_000, 0, 0)).toBe(50);
  });
});
