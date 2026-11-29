import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, type Group, api, isNetworkError } from '@/api/client';
import { ENGINE_VERSION, type Level, type Puzzle, type Technique, parseGrid, solve } from '@/engine';
import { AccountScreen } from '@/components/AccountScreen';
import { GameScreen, type WinInfo } from '@/components/GameScreen';
import { GroupScreen } from '@/components/GroupScreen';
import { HelpScreen } from '@/components/HelpScreen';
import { HomeScreen } from '@/components/HomeScreen';
import { SettingsScreen } from '@/components/SettingsScreen';
import { StatsScreen } from '@/components/StatsScreen';
import { flushPending, queueFinish } from '@/game/pending';
import { dailyPuzzle, nextPuzzle } from '@/game/puzzles';
import { type GameState, newGame } from '@/game/state';
import { type GameRecord, addRecord, bestByLevel, toRecord } from '@/game/history';
import { loadGame, loadHistory, saveGame, saveHistory } from '@/game/storage';
import { localDate } from '@/shared/score';
import { useAccount } from '@/lib/account-context';
import { ONLINE } from '@/lib/features';

type ScreenName = 'home' | 'game' | 'settings' | 'help' | 'stats' | 'account' | 'group';

const INVITE_KEY = 'sudoku:invite';

/** Reads /join/CODE and /auth?token=… links once, then cleans the URL. */
function takeLinkFromUrl(): { invite: string | null; token: string | null } {
  if (!ONLINE) {
    if (location.pathname !== '/') history.replaceState(null, '', '/');
    return { invite: null, token: null };
  }
  const join = /^\/join\/([A-Za-z0-9-]+)\/?$/.exec(location.pathname);
  const token = location.pathname === '/auth' ? new URLSearchParams(location.search).get('token') : null;
  if (join || location.pathname === '/auth') history.replaceState(null, '', '/');
  let invite = join ? join[1] : null;
  try {
    if (invite) localStorage.setItem(INVITE_KEY, invite);
    else invite = localStorage.getItem(INVITE_KEY);
  } catch {
    // Storage unavailable: the invite only lasts for this visit.
  }
  return { invite, token };
}

export function App() {
  const { me, setMe } = useAccount();
  const signedIn = Boolean(me?.user);
  const [game, setGame] = useState<GameState | null>(null);
  const [history, setHistory] = useState<GameRecord[]>([]);
  const [helpFocus, setHelpFocus] = useState<Technique | null>(null);
  const [screen, setScreen] = useState<ScreenName>('home');
  // Where Settings/Help return to, and whether the game reopens paused.
  const [returnTo, setReturnTo] = useState<ScreenName>('home');
  const [group, setGroup] = useState<Group | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [link] = useState(takeLinkFromUrl);
  const [invite, setInvite] = useState(link.invite);
  const [notice, setNotice] = useState<string | null>(null);
  const [daily, setDaily] = useState<{ finished: Level[]; busy: boolean; error: string | null }>({
    finished: [],
    busy: false,
    error: null,
  });

  useEffect(() => {
    void Promise.all([loadGame(), loadHistory()]).then(([saved, h]) => {
      if (saved) setGame(saved);
      setHistory(h);
      setLoaded(true);
    });
  }, []);

  // Magic link: sign in, then show the account screen.
  useEffect(() => {
    if (!link.token) return;
    setScreen('account');
    api
      .verifyToken(link.token)
      .then(setMe)
      .catch((e) => setNotice(e instanceof ApiError ? e.message : 'Could not sign in. Please try again.'));
  }, [link.token, setMe]);

  // An invite link opens the account screen, which joins once signed in.
  useEffect(() => {
    if (link.invite && !link.token) setScreen('account');
  }, [link.invite, link.token]);

  // Submit results that were queued while offline.
  useEffect(() => {
    if (!signedIn) return;
    void flushPending();
    const onOnline = () => void flushPending();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [signedIn]);

  // Which daily puzzles are done today, refreshed when coming back home.
  useEffect(() => {
    if (!signedIn || screen !== 'home') return;
    api
      .dailyStatus(localDate())
      .then((s) => setDaily((d) => ({ ...d, finished: s.finished })))
      .catch(() => {});
  }, [signedIn, screen]);

  // Autosave within 300 ms of any change, then whatever is newest at that
  // point. (Not a debounce: the timer changes the game every second, which
  // would keep postponing it.) Also flushed when the page is hidden.
  const latest = useRef(game);
  latest.current = game;
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!game || saveTimer.current) return;
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      if (latest.current) void saveGame(latest.current);
    }, 300);
  }, [game]);
  useEffect(() => {
    const flush = () => {
      if (document.hidden && latest.current) void saveGame(latest.current);
    };
    document.addEventListener('visibilitychange', flush);
    return () => document.removeEventListener('visibilitychange', flush);
  }, []);

  const changeHistory = useCallback((fn: (h: GameRecord[]) => GameRecord[]) => {
    setHistory((h) => {
      const next = fn(h);
      void saveHistory(next);
      return next;
    });
  }, []);

  const update = useCallback((fn: (g: GameState) => GameState) => {
    setGame((g) => (g ? fn(g) : g));
  }, []);

  const begin = useCallback((state: GameState) => {
    setGame(state);
    setReturnTo('home');
    setScreen('game');
  }, []);

  const start = useCallback(
    async (level: Level) => {
      const puzzle = await nextPuzzle(level, latest.current?.puzzle.id);
      begin(newGame(puzzle));
      // Signed in: register the game so its result counts for the groups.
      // Offline it simply stays a local game.
      if (signedIn) {
        api
          .startGame({ level, puzzleId: puzzle.id, givens: puzzle.givens })
          .then(({ gameId }) => update((g) => (g.puzzle.id === puzzle.id ? { ...g, serverGameId: gameId } : g)))
          .catch(() => {});
      }
    },
    [begin, signedIn, update],
  );

  const startDaily = useCallback(
    async (level: Level) => {
      setDaily((d) => ({ ...d, busy: true, error: null }));
      try {
        const date = localDate();
        const current = latest.current;
        const id = `daily-${date}-${level}`;
        // Resume today's daily if it's the saved game.
        if (current && current.puzzle.id === id && !current.completed) {
          setReturnTo('home');
          setScreen('game');
          return;
        }
        if (!ONLINE) {
          // Offline daily: generated on the device from the date, the same on every phone.
          begin({ ...newGame(await dailyPuzzle(date, level)), daily: date });
          return;
        }
        const d = await api.daily(date, level);
        const solution = solve(parseGrid(d.givens));
        if (!solution) throw new Error('Invalid daily puzzle');
        const puzzle: Puzzle = {
          id,
          engineVersion: ENGINE_VERSION,
          level,
          seed: 0,
          givens: d.givens,
          solution: Array.from(solution).join(''),
        };
        // The daily only counts when the server saw it start, so wait for it.
        const { gameId } = await api.startGame({ level, puzzleId: id, givens: d.givens, daily: date });
        begin({ ...newGame(puzzle), serverGameId: gameId, daily: date });
      } catch (e) {
        setDaily((d) => ({
          ...d,
          error: e instanceof ApiError ? e.message : 'The daily puzzle needs an internet connection.',
        }));
      } finally {
        setDaily((d) => ({ ...d, busy: false }));
      }
    },
    [begin],
  );

  // Each puzzle's win is recorded once, even if the game screen remounts.
  const wins = useRef(new Map<string, Promise<WinInfo>>());
  const complete = useCallback(
    (g: GameState): Promise<WinInfo> => {
      const known = wins.current.get(g.puzzle.id);
      if (known) return known;
      const record = toRecord(g);
      const previousBest = bestByLevel(history)[g.puzzle.level]?.totalMs ?? null;
      const isNewBest = previousBest === null || record.totalMs < previousBest;
      changeHistory((h) => addRecord(h, record));
      const local: WinInfo = { best: isNewBest ? record.totalMs : previousBest, isNewBest };

      const submit = async (): Promise<WinInfo> => {
        if (!g.serverGameId) return { ...local, submission: signedIn ? 'local' : 'signed-out' };
        const body = {
          grid: g.values.join(''),
          elapsedMs: Math.round(g.elapsedMs),
          mistakes: g.mistakes,
          hints: g.hintsUsed,
        };
        try {
          const { score } = await api.finishGame(g.serverGameId, body);
          if (g.daily) setDaily((d) => ({ ...d, finished: [...d.finished, g.puzzle.level] }));
          return { ...local, submission: 'submitted', score };
        } catch (e) {
          if (isNetworkError(e)) {
            await queueFinish(g.serverGameId, body);
            return { ...local, submission: 'queued' };
          }
          return { ...local, submission: 'rejected', message: (e as Error).message };
        }
      };
      const promise = submit();
      wins.current.set(g.puzzle.id, promise);
      return promise;
    },
    [changeHistory, history, signedIn],
  );

  const open = (target: ScreenName) => {
    setReturnTo(screen === 'group' ? 'account' : screen);
    setScreen(target);
  };
  const back = () => setScreen(returnTo);
  const openGroup = useCallback((g: Group) => {
    setGroup(g);
    setReturnTo('account');
    setScreen('group');
  }, []);
  const inviteHandled = useCallback(() => {
    setInvite(null);
    try {
      localStorage.removeItem(INVITE_KEY);
    } catch {
      // Nothing stored.
    }
  }, []);

  if (!loaded) return null;

  switch (screen) {
    case 'settings':
      return <SettingsScreen onBack={back} />;
    case 'help':
      return (
        <HelpScreen
          focus={helpFocus}
          onBack={() => {
            setHelpFocus(null);
            back();
          }}
        />
      );
    case 'stats':
      return (
        <StatsScreen
          history={history}
          onReset={() => changeHistory(() => [])}
          onLearn={(t) => {
            setHelpFocus(t);
            setReturnTo('stats');
            setScreen('help');
          }}
          onBack={back}
        />
      );
    case 'account':
      return (
        <AccountScreen
          onBack={() => setScreen('home')}
          onOpenGroup={openGroup}
          pendingInvite={invite}
          onInviteHandled={inviteHandled}
          notice={notice}
        />
      );
    case 'group':
      if (group) {
        return <GroupScreen group={group} onBack={() => setScreen('account')} onLeft={() => setScreen('account')} />;
      }
      break;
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
            onNewGame={() => void (game.daily ? setScreen('home') : start(game.puzzle.level))}
            onOpen={open}
            onComplete={complete}
            startPaused={returnTo === 'game'}
          />
        );
      }
  }
  return (
    <HomeScreen
      saved={game}
      onContinue={() => {
        setReturnTo('home');
        setScreen('game');
      }}
      onNewGame={(l) => void start(l)}
      onOpen={open}
      daily={
        !ONLINE
          ? { ...daily, finished: history.filter((r) => r.daily === localDate()).map((r) => r.level) }
          : signedIn
            ? daily
            : null
      }
      onDaily={(l) => void startDaily(l)}
    />
  );
}
