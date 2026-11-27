// On-device persistence (IndexedDB via idb-keyval). Failures are swallowed:
// private browsing or blocked storage must never break the game.

import { createStore, del, get, set } from 'idb-keyval';
import { LEVELS, type Level, type Puzzle } from '@/engine';
import type { GameState } from './state';
import { type Stats, emptyStats } from './stats';

const store = createStore('sudoku', 'kv');

async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

export const loadGame = () => safe(() => get<GameState>('game', store), undefined);
export const saveGame = (game: GameState) => safe(() => set('game', game, store), undefined);
export const clearGame = () => safe(() => del('game', store), undefined);

export const loadPool = (level: Level) =>
  safe(async () => (await get<Puzzle[]>(`pool:${level}`, store)) ?? [], [] as Puzzle[]);
export const savePool = (level: Level, pool: Puzzle[]) =>
  safe(() => set(`pool:${level}`, pool, store), undefined);

export const loadStats = () =>
  safe(async () => {
    const stats = await get<Stats>('stats', store);
    if (stats) return { ...emptyStats(), ...stats };
    // Carry over best times saved before stats existed.
    const migrated = emptyStats();
    for (const level of LEVELS) {
      const best = await get<number>(`best:${level}`, store);
      if (best !== undefined) migrated[level].bestMs = best;
    }
    return migrated;
  }, emptyStats());
export const saveStats = (stats: Stats) => safe(() => set('stats', stats, store), undefined);
