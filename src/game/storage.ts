// On-device persistence (IndexedDB via idb-keyval). Failures are swallowed:
// private browsing or blocked storage must never break the game.

import { createStore, del, get, set } from 'idb-keyval';
import type { Level, Puzzle } from '@/engine';
import type { GameState } from './state';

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

export const loadBestTime = (level: Level) =>
  safe(() => get<number>(`best:${level}`, store), undefined);
export const saveBestTime = (level: Level, ms: number) =>
  safe(() => set(`best:${level}`, ms, store), undefined);
