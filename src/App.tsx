import { useCallback, useEffect, useRef, useState } from 'react';
import type { Level } from '@/engine';
import { GameScreen, type WinInfo } from '@/components/GameScreen';
import { HelpScreen } from '@/components/HelpScreen';
import { HomeScreen } from '@/components/HomeScreen';
import { SettingsScreen } from '@/components/SettingsScreen';
import { StatsScreen } from '@/components/StatsScreen';
import { nextPuzzle } from '@/game/puzzles';
import { type GameState, newGame } from '@/game/state';
import { type Stats, emptyStats, recordAbandon, recordStart, recordWin } from '@/game/stats';
import { loadGame, loadStats, saveGame, saveStats } from '@/game/storage';

type ScreenName = 'home' | 'game' | 'settings' | 'help' | 'stats';

export function App() {
  const [game, setGame] = useState<GameState | null>(null);
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [screen, setScreen] = useState<ScreenName>('home');
  // Where Settings/Help return to, and whether the game reopens paused.
  const [returnTo, setReturnTo] = useState<ScreenName>('home');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void Promise.all([loadGame(), loadStats()]).then(([saved, s]) => {
      if (saved) setGame(saved);
      setStats(s);
      setLoaded(true);
    });
  }, []);

  // Autosave, debounced; flushed when the page is hidden.
  const latest = useRef(game);
  latest.current = game;
  useEffect(() => {
    if (!game) return;
    const id = setTimeout(() => void saveGame(game), 400);
    return () => clearTimeout(id);
  }, [game]);
  useEffect(() => {
    const flush = () => {
      if (document.hidden && latest.current) void saveGame(latest.current);
    };
    document.addEventListener('visibilitychange', flush);
    return () => document.removeEventListener('visibilitychange', flush);
  }, []);

  const changeStats = useCallback((fn: (s: Stats) => Stats) => {
    setStats((s) => {
      const next = fn(s);
      void saveStats(next);
      return next;
    });
  }, []);

  const update = useCallback((fn: (g: GameState) => GameState) => {
    setGame((g) => (g ? fn(g) : g));
  }, []);

  const start = useCallback(
    async (level: Level) => {
      const previous = latest.current;
      if (previous && !previous.completed && previous.undo.length > 0) {
        changeStats((s) => recordAbandon(s, previous.puzzle.level));
      }
      const puzzle = await nextPuzzle(level, previous?.puzzle.id);
      changeStats((s) => recordStart(s, level));
      setGame(newGame(puzzle));
      setReturnTo('home');
      setScreen('game');
    },
    [changeStats],
  );

  // Each puzzle's win is recorded once, even if the game screen remounts.
  const wins = useRef(new Map<string, WinInfo>());
  const complete = useCallback(
    async (g: GameState): Promise<WinInfo> => {
      const known = wins.current.get(g.puzzle.id);
      if (known) return known;
      const result = recordWin(stats, g.puzzle.level, g.elapsedMs, g.hintsUsed);
      const info = { best: result.stats[g.puzzle.level].bestMs, isNewBest: result.isNewBest };
      wins.current.set(g.puzzle.id, info);
      changeStats(() => result.stats);
      return info;
    },
    [changeStats, stats],
  );

  const open = (target: ScreenName) => {
    setReturnTo(screen);
    setScreen(target);
  };
  const back = () => setScreen(returnTo);

  if (!loaded) return null;

  switch (screen) {
    case 'settings':
      return <SettingsScreen onBack={back} />;
    case 'help':
      return <HelpScreen onBack={back} />;
    case 'stats':
      return <StatsScreen stats={stats} onReset={() => changeStats(emptyStats)} onBack={back} />;
    case 'game':
      if (game) {
        return (
          <GameScreen
            game={game}
            update={update}
            onHome={() => {
              setReturnTo('home');
              setScreen('home');
            }}
            onNewGame={() => void start(game.puzzle.level)}
            onOpen={open}
            onComplete={complete}
            startPaused={returnTo === 'game'}
          />
        );
      }
  }
  return <HomeScreen saved={game} onContinue={() => {
        setReturnTo('home');
        setScreen('game');
      }} onNewGame={(l) => void start(l)} onOpen={open} />;
}
