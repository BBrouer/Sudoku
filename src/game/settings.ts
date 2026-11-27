// Player settings. Kept in localStorage (small and synchronous, so the theme
// applies before first paint); failures fall back to defaults.

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  /** Instant: wrong entries turn red and the mistake counter shows. Off: no feedback. */
  mistakeChecking: 'instant' | 'off';
  highlightPeers: boolean;
  highlightSameDigit: boolean;
  /** Mark digits that repeat in a row, column or box. */
  highlightConflicts: boolean;
  autoRemoveNotes: boolean;
  showTimer: boolean;
  /** Vibrate on mistakes (Android; iPhone browsers don't support vibration). */
  haptics: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  mistakeChecking: 'instant',
  highlightPeers: true,
  highlightSameDigit: true,
  highlightConflicts: true,
  autoRemoveNotes: true,
  showTimer: true,
  haptics: true,
};

const KEY = 'sudoku:settings';

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage unavailable (private mode); settings last for this visit only.
  }
}
