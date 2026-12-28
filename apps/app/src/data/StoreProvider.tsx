import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { connect } from './connect';
import type { Status, Store } from './store';

const Context = createContext<Store | undefined>(undefined);

/** Opens the data once for the whole app. `children` are shown when it is ready. */
export function StoreProvider({ children, waiting }: { children: ReactNode; waiting(error?: string): ReactNode }) {
  const [store, setStore] = useState<Store>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    connect().then(setStore, (reason) => setError(messageOf(reason)));
  }, []);
  return store ? <Context.Provider value={store}>{children}</Context.Provider> : waiting(error);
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
