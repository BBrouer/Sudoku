import type { Level } from '@/engine';
import { scoreBreakdown } from '@/shared/score';
import { LEVEL_INFO } from './levels';
import { formatTime } from './utils';

/** A short, text-message-friendly result for a daily puzzle. */
export function dailyShareText(
  date: string,
  level: Level,
  elapsedMs: number,
  mistakes: number,
  hints: number,
  url: string,
): string {
  const [y, m, d] = date.split('-').map(Number);
  const day = new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const b = scoreBreakdown(level, elapsedMs, mistakes, hints);
  const extras = [
    hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : '',
    mistakes ? `${mistakes} ${mistakes === 1 ? 'mistake' : 'mistakes'}` : '',
  ].filter(Boolean);
  return [
    `Sudoku daily · ${LEVEL_INFO[level].label} · ${day}`,
    `⏱️ ${formatTime(b.totalMs)} · ${b.score} pts`,
    extras.length ? `${formatTime(elapsedMs)} + ${extras.join(' + ')}` : 'Clean solve ✨',
    url,
  ].join('\n');
}
