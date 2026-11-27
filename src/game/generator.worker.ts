import { type Level, generate } from '@/engine';

export interface GenerateRequest {
  id: number;
  level: Level;
  seed: number;
}

const ctx = self as unknown as {
  onmessage: (e: MessageEvent<GenerateRequest>) => void;
  postMessage: (msg: unknown) => void;
};

ctx.onmessage = (e) => {
  const { id, level, seed } = e.data;
  ctx.postMessage({ id, puzzle: generate(level, seed) });
};
