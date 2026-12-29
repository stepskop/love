import { createContext, Fragment, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { connect } from './connect';
import type { Connection, Opened } from './connection';
import type { Status, Store } from './store';

const Context = createContext<Store | undefined>(undefined);
const AccountContext = createContext<{ email?: string; signOut(): Promise<void> } | undefined>(undefined);

interface StoreProviderProps {
  /** The app. Shown when the data is ready. */
  children: ReactNode;
  waiting(error: string | undefined, tryAgain: () => void): ReactNode;
  signIn(opened: Extract<Opened, { kind: 'signIn' }>, connection: Connection): ReactNode;
}

/** Opens the data once for the whole app, and asks for a sign-in when that is needed. */
export function StoreProvider({ children, waiting, signIn }: StoreProviderProps) {
  const [connection, setConnection] = useState<Connection>();
  const [opened, setOpened] = useState<Opened>();
  const [error, setError] = useState<string>();
  const open = useCallback((connection?: Connection) => {
    setError(undefined);
    connection?.open().catch((reason) => setError(messageOf(reason)));
  }, []);
  useEffect(() => {
    const made = connect(setOpened);
    setConnection(made);
    open(made);
  }, []);
  if (!connection || !opened) return waiting(error, () => open(connection));
  const shown = opened.kind === 'ready' ? opened : opened.before;
  return (
    <>
      {shown && (
        <Context.Provider value={shown.store}>
          <AccountContext.Provider value={{ email: shown.email, signOut: connection.signOut }}>
            {/* Nothing of one person stays on the screen for the next one. */}
            <Fragment key={shown.email}>{children}</Fragment>
          </AccountContext.Provider>
        </Context.Provider>
      )}
      {opened.kind === 'signIn' && signIn(opened, connection)}
    </>
  );
}

export function useAccount() {
  const account = useContext(AccountContext);
  if (!account) throw new Error('Put a StoreProvider around the app');
  return account;
}

export function useStore(): Store {
  const store = useContext(Context);
  if (!store) throw new Error('Put a StoreProvider around the app');
  return store;
}

/** Reads something from the store, and again after every change. `read` must stay the same function. */
export function useData<T>(read: (store: Store) => Promise<T>): { data?: T; error?: string } {
  const store = useStore();
  const [result, setResult] = useState<{ data?: T; error?: string }>({});
  useEffect(() => {
    let loading = false;
    let again = false;
    let mounted = true;
    // One read at a time. During a first sync the data changes faster than the page can show it.
    const load = async () => {
      again = true;
      if (loading) return;
      loading = true;
      try {
        while (again && mounted) {
          again = false;
          const data = await read(store);
          if (mounted) setResult({ data });
        }
      } catch (reason) {
        // In the browser, the connection can be lost. What is on the screen stays.
        if (mounted) setResult(({ data }) => ({ data, error: messageOf(reason) }));
      } finally {
        loading = false;
      }
    };
    void load();
    const stop = store.subscribe(() => void load());
    return () => {
      mounted = false;
      stop();
    };
  }, [store, read]);
  return result;
}

const readStatus = (store: Store) => store.status();
export const useStatus = (): Status | undefined => useData(readStatus).data;

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
