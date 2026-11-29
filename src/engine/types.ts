export const LEVELS = ['novice', 'normal', 'experienced', 'hard'] as const;
export type Level = (typeof LEVELS)[number];

/** Allowed number of givens per level (SPEC.md §3). */
export const GIVEN_RANGE: Record<Level, readonly [min: number, max: number]> = {
  novice: [40, 45],
  normal: [32, 39],
  experienced: [27, 31],
  hard: [22, 26],
};

export function levelRank(level: Level): number {
  return LEVELS.indexOf(level);
}

/** Bump when a change to the engine would make a seed produce a different puzzle. */
export const ENGINE_VERSION = 1;

export interface Puzzle {
  /** `${engineVersion}-${level}-${seed}`; enough to regenerate the puzzle. */
  id: string;
  engineVersion: number;
  level: Level;
  seed: number;
  /** 81 chars, '0' = empty. */
  givens: string;
  /** 81 chars. */
  solution: string;
}
