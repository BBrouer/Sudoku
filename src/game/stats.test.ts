import { describe, expect, it } from 'vitest';
import { averageMs, emptyStats, recordAbandon, recordStart, recordWin, winRate } from './stats';

describe('stats', () => {
  it('tracks starts, wins, averages and best times', () => {
    let s = recordStart(recordStart(emptyStats(), 'hard'), 'hard');
    let r = recordWin(s, 'hard', 600_000, 0);
    expect(r.isNewBest).toBe(true);
    r = recordWin(r.stats, 'hard', 400_000, 2); // faster, but used hints
    expect(r.isNewBest).toBe(false);
    s = r.stats;
    expect(s.hard).toMatchObject({ started: 2, won: 2, bestMs: 600_000, currentStreak: 2, bestStreak: 2 });
    expect(winRate(s.hard)).toBe(1);
    expect(averageMs(s.hard)).toBe(500_000);
    expect(s.novice.started).toBe(0);
  });

  it('resets the streak on abandon but keeps the best streak', () => {
    let s = recordWin(emptyStats(), 'normal', 1000, 0).stats;
    s = recordWin(s, 'normal', 1000, 0).stats;
    s = recordAbandon(s, 'normal');
    expect(s.normal.currentStreak).toBe(0);
    expect(s.normal.bestStreak).toBe(2);
  });

  it('has no rate or average before any games', () => {
    expect(winRate(emptyStats().novice)).toBeNull();
    expect(averageMs(emptyStats().novice)).toBeNull();
  });
});
