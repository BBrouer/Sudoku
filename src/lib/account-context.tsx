import { type ReactNode, createContext, useCallback, useContext, useEffect, useState } from 'react';
import { type Me, api } from '@/api/client';
import { ONLINE } from './features';

// The last known account, so the app knows who is signed in while offline.
const CACHE_KEY = 'sudoku:me';
const SIGNED_OUT: Me = { user: null, groups: [] };

function cached(): Me | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as Me) : null;
  } catch {
    return null;
  }
}

interface AccountValue {
  /** Null until the first check has finished. */
  me: Me | null;
  setMe: (me: Me) => void;
  refresh: () => Promise<void>;
}

const AccountContext = createContext<AccountValue>({ me: null, setMe: () => {}, refresh: async () => {} });

export function AccountProvider({ children }: { children: ReactNode }) {
  const [me, setMeState] = useState<Me | null>(() => (ONLINE ? cached() : SIGNED_OUT));

  const setMe = useCallback((next: Me) => {
    setMeState(next);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(next));
    } catch {
      // Storage unavailable; the account is just not cached.
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      setMe(await api.me());
    } catch {
      // Offline or server error: keep the cached account (or treat as signed out).
      setMeState((m) => m ?? SIGNED_OUT);
    }
  }, [setMe]);

  useEffect(() => {
    if (ONLINE) void refresh();
  }, [refresh]);

  return <AccountContext.Provider value={{ me, setMe, refresh }}>{children}</AccountContext.Provider>;
}

export const useAccount = () => useContext(AccountContext);
