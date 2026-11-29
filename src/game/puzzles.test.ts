import { describe, expect, it } from 'vitest';
import { dailyPuzzle, seedFrom } from './puzzles';

describe('offline daily puzzle', () => {
  it('is the same for a date and level on every device, and differs otherwise', async () => {
    const a = await dailyPuzzle('2026-11-29', 'normal');
    expect(await dailyPuzzle('2026-11-29', 'normal')).toEqual(a);
    expect(a.id).toBe('daily-2026-11-29-normal');
    expect((await dailyPuzzle('2026-11-30', 'normal')).givens).not.toBe(a.givens);
    expect(seedFrom('daily:2026-11-29:normal')).not.toBe(seedFrom('daily:2026-11-29:hard'));
  });
});
