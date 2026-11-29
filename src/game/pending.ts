// Finished online games whose result couldn't be submitted (offline); retried later.

import { type FinishBody, api, isNetworkError } from '@/api/client';
import { createStore, get, set } from 'idb-keyval';

const store = createStore('sudoku-pending', 'kv');

interface Pending {
  gameId: string;
  body: FinishBody;
}

async function load(): Promise<Pending[]> {
  try {
    return (await get<Pending[]>('finish', store)) ?? [];
  } catch {
    return [];
  }
}

async function save(items: Pending[]) {
  try {
    await set('finish', items, store);
  } catch {
    // Storage unavailable: the result is lost, the local game still counts.
  }
}

export async function queueFinish(gameId: string, body: FinishBody) {
  await save([...(await load()).filter((p) => p.gameId !== gameId), { gameId, body }]);
}

/** Retries queued submissions; keeps the ones that still can't reach the server. */
export async function flushPending() {
  const items = await load();
  if (!items.length) return;
  const keep: Pending[] = [];
  for (const item of items) {
    try {
      await api.finishGame(item.gameId, item.body);
    } catch (e) {
      if (isNetworkError(e)) keep.push(item);
      // Rejected by the server (e.g. already submitted): drop it.
    }
  }
  await save(keep);
}
