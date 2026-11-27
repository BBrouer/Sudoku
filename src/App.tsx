import { useCallback, useEffect, useRef, useState } from 'react';
import type { Level } from '@/engine';
import { GameScreen } from '@/components/GameScreen';
import { HomeScreen } from '@/components/HomeScreen';
import { nextPuzzle } from '@/game/puzzles';
import { type GameState, newGame } from '@/game/state';
import { loadGame, saveGame } from '@/game/storage';

export function App() {
  const [game, setGame] = useState<GameState | null>(null);
  const [screen, setScreen] = useState<'home' | 'game'>('home');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void loadGame().then((saved) => {
      if (saved) setGame(saved);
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

  const update = useCallback((fn: (g: GameState) => GameState) => {
    setGame((g) => (g ? fn(g) : g));
  }, []);

  const start = useCallback(async (level: Level, previousId?: string) => {
    const puzzle = await nextPuzzle(level, previousId);
    setGame(newGame(puzzle));
    setScreen('game');
  }, []);

  if (!loaded) return null;

  if (screen === 'game' && game) {
    return (
      <GameScreen
        game={game}
        update={update}
        onHome={() => setScreen('home')}
        onNewGame={() => void start(game.puzzle.level, game.puzzle.id)}
      />
    );
  }
  return <HomeScreen saved={game} onContinue={() => setScreen('game')} onNewGame={(l) => void start(l)} />;
}
