import type { Connected, Invoice, Keys, NewInvoice, ServiceId } from '@love/connections';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import type { AppsNow, ConnectedApps } from './apps';

export interface Apps {
  /** Missing until it is known what is connected. */
  now?: AppsNow;
  /** Why it isn't known. */
  error?: string;
  keptOn: ConnectedApps['keptOn'];
  /** The service that is being asked now. */
  refreshing?: ServiceId;
  /** Why the last refresh didn't work. */
  problem?: { service: ServiceId; message: string };
  /** Never fails, `problem` says what went wrong. */
  refresh(service: ServiceId): Promise<void>;
  /** Fails with a message for the person. */
  connect(service: ServiceId, keys: Keys): Promise<void>;
  disconnect(service: ServiceId): Promise<void>;
  /** Issues it in Fakturoid. Fails with a message for the person. */
  issue(invoice: NewInvoice): Promise<Invoice>;
}

const Context = createContext<Apps | undefined>(undefined);
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

interface AppsProviderProps {
  apps: ConnectedApps;
  /** Looks again when this changes, such as after signing in again. Nothing is asked while it is undefined. */
  opened: unknown;
  children: ReactNode;
}

/** What is connected, for the whole app, so that a refresh goes on while the person looks at another page. */
export function AppsProvider({ apps, opened, children }: AppsProviderProps) {
  const [now, setNow] = useState<AppsNow>();
  const [error, setError] = useState<string>();
  const [refreshing, setRefreshing] = useState<ServiceId>();
  const [problem, setProblem] = useState<Apps['problem']>();
  const current = useRef(apps);
  /** Answers can come in another order than they were asked for. Only the newest counts. */
  const asked = useRef(0);

  const show = async (ask: Promise<AppsNow>) => {
    const turn = ++asked.current;
    const answer = await ask;
    if (current.current !== apps || asked.current !== turn) return;
    setNow(answer);
    setError(undefined);
  };

  useEffect(() => {
    if (current.current === apps) return;
    current.current = apps;
    setNow(undefined);
    setProblem(undefined);
  }, [apps]);
  useEffect(() => {
    if (!opened) return;
    // What is on the screen stays when this fails.
    const look = () => void show(apps.list()).catch((reason: unknown) => setError(messageOf(reason)));
    look();
    // Another device may have refreshed since.
    const stop = AppState.addEventListener('change', (state) => state === 'active' && look());
    return () => stop.remove();
  }, [apps, opened]);

  const value = useMemo<Apps>(
    () => ({
      now,
      error,
      keptOn: apps.keptOn,
      refreshing,
      problem,
      refresh: async (service) => {
        setRefreshing(service);
        setProblem(undefined);
        try {
          await show(apps.refresh(service));
        } catch (reason) {
          setProblem({ service, message: messageOf(reason) });
          // The failed requests count too.
          await show(apps.list()).catch(() => {});
        } finally {
          setRefreshing(undefined);
        }
      },
      connect: async (service, keys) => {
        await show(apps.connect(service, keys));
        setProblem(undefined);
      },
      disconnect: async (service) => {
        await show(apps.disconnect(service));
        setProblem(undefined);
      },
      issue: async (invoice) => {
        const issuing = apps.issue(invoice);
        try {
          await show(issuing);
        } catch (reason) {
          // The failed requests count too.
          await show(apps.list()).catch(() => {});
          throw reason;
        }
        return connectedTo('fakturoid', await issuing)!.data.invoices.find(({ loveId }) => loveId === invoice.id)!;
      },
    }),
    [apps, now, error, refreshing, problem],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useApps(): Apps {
  const apps = useContext(Context);
  if (!apps) throw new Error('Put a StoreProvider around the app');
  return apps;
}

export const connectedTo = <Id extends ServiceId>(service: Id, now: AppsNow | undefined) =>
  now?.connections.find((one): one is Extract<Connected, { service: Id }> => one.service === service);
