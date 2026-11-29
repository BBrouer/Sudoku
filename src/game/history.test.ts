import { describe, expect, it } from 'vitest';
import { generate } from '@/engine';
import { type GameRecord, HISTORY_LIMIT, addRecord, bestByLevel, practise, progress, toRecord } from './history';
import { newGame } from './state';

const rec = (over: Partial<GameRecord>): GameRecord => ({
  puzzleId: 'p',
  level: 'normal',
  finishedAt: 0,
  elapsedMs: 600_000,
  totalMs: 600_000,
  hints: 0,
  mistakes: 0,
  hintTechniques: [],
  usedNotes: false,
  ...over,
});

describe('history', () => {
  it('builds a record with the total time and what was used', () => {
    const g = { ...newGame(generate('hard', 1)!), elapsedMs: 900_000, mistakes: 2, hintsUsed: 1 };
    const r = toRecord({ ...g, hintTechniques: ['xWing'], usedNotes: true }, 42);
    expect(r).toMatchObject({
      level: 'hard',
      totalMs: 900_000 + 30_000 + 20_000,
      hintTechniques: ['xWing'],
      usedNotes: true,
      finishedAt: 42,
    });
    expect(r.daily).toBeUndefined();
  });

  it('keeps the newest games, up to the limit', () => {
    let h: GameRecord[] = [];
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) h = addRecord(h, rec({ finishedAt: i }));
    expect(h).toHaveLength(HISTORY_LIMIT);
    expect(h[0].finishedAt).toBe(HISTORY_LIMIT + 4);
  });

  it('compares the last ten games with the ten before', () => {
    const older = Array.from({ length: 10 }, () => rec({ hints: 3, mistakes: 2 }));
    const newer = Array.from({ length: 10 }, (_, i) => rec({ hints: i < 3 ? 1 : 0 }));
    const { recent, before } = progress([...newer, ...older]);
    expect(recent).toEqual({ games: 10, clean: 7, hintsPerGame: 0.3, mistakesPerGame: 0 });
    expect(before).toMatchObject({ clean: 0, hintsPerGame: 3, mistakesPerGame: 2 });
    expect(progress([]).recent).toBeNull();
  });

  it('ranks the techniques you needed help with', () => {
    const h = [
      rec({ hintTechniques: ['xWing', 'pointing'] }),
      rec({ hintTechniques: ['xWing'] }),
    ];
    expect(practise(h)).toEqual([
      { technique: 'xWing', count: 2 },
      { technique: 'pointing', count: 1 },
    ]);
  });

  it('finds the best total time per level', () => {
    const best = bestByLevel([rec({ totalMs: 500_000 }), rec({ totalMs: 400_000, puzzleId: 'b' }), rec({ level: 'hard' })]);
    expect(best.normal?.puzzleId).toBe('b');
    expect(best.hard?.totalMs).toBe(600_000);
    expect(best.novice).toBeNull();
  });
});
