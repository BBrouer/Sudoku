// Puzzle supply. New games come from a small pool in IndexedDB that a Web
// Worker keeps topped up; the bundled puzzles cover first run and the case
// where the pool is empty, so starting a game is always instant.

import type { Level, Puzzle } from '@/engine';
import bundled from '@/data/puzzles.json';
import type { GenerateRequest } from './generator.worker';
import { loadPool, savePool } from './storage';

const POOL_SIZE = 3;

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, (p: Puzzle | null) => void>();
const refilling = new Set<Level>();

function generateInWorker(level: Level): Promise<Puzzle | null> {
  if (typeof Worker === 'undefined') return Promise.resolve(null);
  if (!worker) {
    worker = new Worker(new URL('./generator.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; puzzle: Puzzle | null }>) => {
      pending.get(e.data.id)?.(e.data.puzzle);
      pending.delete(e.data.id);
    };
  }
  const id = nextId++;
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  return new Promise((resolve) => {
    pending.set(id, resolve);
    worker!.postMessage({ id, level, seed } satisfies GenerateRequest);
  });
}

async function refill(level: Level): Promise<void> {
  if (refilling.has(level)) return;
  refilling.add(level);
  try {
    for (;;) {
      const pool = await loadPool(level);
      if (pool.length >= POOL_SIZE) return;
      const puzzle = await generateInWorker(level);
      if (!puzzle) return;
      await savePool(level, [...(await loadPool(level)), puzzle]);
    }
  } finally {
    refilling.delete(level);
  }
}

function randomBundled(level: Level, exclude?: string): Puzzle {
  const list = (bundled as Record<Level, Puzzle[]>)[level];
  const choices = list.length > 1 ? list.filter((p) => p.id !== exclude) : list;
  return choices[Math.floor(Math.random() * choices.length)];
}

/** A fresh puzzle for `level`, immediately; refills the pool in the background. */
export async function nextPuzzle(level: Level, previousId?: string): Promise<Puzzle> {
  const pool = await loadPool(level);
  const puzzle = pool.shift() ?? randomBundled(level, previousId);
  await savePool(level, pool);
  void refill(level);
  return puzzle;
}
