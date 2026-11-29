import { describe, expect, it } from 'vitest';
import { dailyShareText } from './share';

describe('daily share text', () => {
  it('shows total time, score and what it included', () => {
    const text = dailyShareText('2026-11-29', 'normal', 424_000, 3, 2, 'https://example.test');
    const lines = text.split('\n');
    expect(lines[0]).toMatch(/^Sudoku daily · Normal · /);
    expect(lines[1]).toBe(`⏱️ 8:34 · ${Math.round((250 * 720) / 514)} pts`);
    expect(lines[2]).toBe('7:04 + 2 hints + 3 mistakes');
    expect(lines[3]).toBe('https://example.test');
  });

  it('celebrates a clean solve', () => {
    expect(dailyShareText('2026-11-29', 'hard', 900_000, 0, 0, 'u').split('\n')[2]).toBe('Clean solve ✨');
  });
});
