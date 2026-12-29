import { createContext, Fragment, useContext, useEffect, useState, type ReactNode } from 'react';

import { AppsProvider } from './AppsProvider';
import { connect } from './connect';
import type { Connection, Opened } from './connection';
import type { People } from './people';
import type { Status, Store } from './store';

const Context = createContext<Store | undefined>(undefined);
type Ready = Extract<Opened, { kind: 'ready' }>;
const AccountContext = createContext<{ connection: Connection; email?: string; server?: string; people?: People } | undefined>(undefined);

interface StoreProviderProps {
  /** The app. Shown when the data is ready. */
  children: ReactNode;
  waiting(error: string | undefined, tryAgain: () => void): ReactNode;
  /** What to ask before there is anything to show, or over the app. */
  ask(opened: Exclude<Opened, Ready>, connection: Connection): ReactNode;
}

/** Opens the data once for the whole app, and asks what it needs for that. */
export function StoreProvider({ children, waiting, ask }: StoreProviderProps) {
  const [connection, setConnection] = useState<Connection>();
  const [opened, setOpened] = useState<Opened>();
  const [error, setError] = useState<string>();
  const open = async () => {
    setError(undefined);
    try {
      const made = connection ?? (await connect(setOpened));
      setConnection(made);
      await made.open();
    } catch (reason) {
      setError(messageOf(reason));
    }
  };
  useEffect(() => void open(), []);
  if (!connection || !opened) return waiting(error, open);
  let shown: Omit<Ready, 'kind'> | undefined;
  if (opened.kind === 'ready') shown = opened;
  else if (opened.kind === 'signIn' && opened.before) shown = { ...opened.before, whose: opened.before.email };
  return (
    <>
      {shown && (
        <Context.Provider value={shown.store}>
          <AccountContext.Provider value={{ connection, email: shown.email, server: shown.server, people: shown.people }}>
            {/* Nothing of one person stays on the screen for the next one. */}
            <Fragment key={shown.whose}>
              <AppsProvider apps={shown.apps} opened={opened.kind === 'ready' ? opened : undefined}>
                {children}
              </AppsProvider>
            </Fragment>
          </AccountContext.Provider>
        </Context.Provider>
      )}
      {opened.kind !== 'ready' && ask(opened, connection)}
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
