import type { Connected, Keys, ServiceId } from '@love/connections';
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
  /** For a refresh that nobody pressed. Asks the service only when no other device has refreshed since `seen`. */
  refreshOld(service: ServiceId, seen: number): Promise<void>;
  /** When this app last tried, also when it failed. */
  triedAt(service: ServiceId): number;
  /** Fails with a message for the person. */
  connect(service: ServiceId, keys: Keys): Promise<void>;
  disconnect(service: ServiceId): Promise<void>;
}

/** For a screen that keeps its data fresh by itself. */
const FRESH_FOR_MS = 5 * 60_000;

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
  const tried = useRef<Partial<Record<ServiceId, number>>>({});
  const busy = useRef(false);

  const show = async (ask: Promise<AppsNow>) => {
    const turn = ++asked.current;
    const answer = await ask;
    if (current.current === apps && asked.current === turn) {
      setNow(answer);
      setError(undefined);
    }
    return answer;
  };
  const refresh = async (service: ServiceId, seen?: number) => {
    tried.current[service] = Date.now();
    busy.current = true;
    setRefreshing(service);
    setProblem(undefined);
    try {
      if (seen !== undefined) {
        const found = connectedTo(service, await show(apps.list()));
        if (!found || found.refreshedAt > seen) return;
      }
      await show(apps.refresh(service));
    } catch (reason) {
      setProblem({ service, message: messageOf(reason) });
      // The failed requests count too.
      await show(apps.list()).catch(() => {});
    } finally {
      busy.current = false;
      setRefreshing(undefined);
    }
  };

  useEffect(() => {
    if (current.current === apps) return;
    current.current = apps;
    setNow(undefined);
    setProblem(undefined);
    tried.current = {};
  }, [apps]);
  useEffect(() => {
    if (!opened) return;
    // What is on the screen stays when this fails.
    const look = () => {
      // The answer of a refresh is newer, and must not be dropped for this one.
      if (!busy.current) show(apps.list()).catch((reason: unknown) => setError(messageOf(reason)));
    };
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
      refresh: (service) => refresh(service),
      refreshOld: async (service, seen) => {
        if (opened) await refresh(service, seen);
      },
      triedAt: (service) => tried.current[service] ?? 0,
      connect: async (service, keys) => {
        await show(apps.connect(service, keys));
        setProblem(undefined);
      },
      disconnect: async (service) => {
        await show(apps.disconnect(service));
        setProblem(undefined);
      },
    }),
    [apps, opened, now, error, refreshing, problem],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useApps(): Apps {
  const apps = useContext(Context);
  if (!apps) throw new Error('Put a StoreProvider around the app');
  return apps;
}

/** While `shown`, refreshes right away when the data is older than 5 minutes, and then every 5 minutes. Not while the app is in the background. */
export function useKeptFresh(service: ServiceId, shown: boolean): void {
  const { now, refreshing, refreshOld, triedAt } = useApps();
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const stop = AppState.addEventListener('change', (state) => setActive(state !== 'background'));
    return () => stop.remove();
  }, []);
  const refreshedAt = connectedTo(service, now)?.refreshedAt;
  useEffect(() => {
    if (!shown || !active || refreshedAt === undefined || refreshing) return;
    // The time of the refresh comes from the server, whose clock can be ahead.
    const age = Math.max(0, Date.now() - Math.max(refreshedAt, triedAt(service)));
    const timer = setTimeout(() => void refreshOld(service, refreshedAt), Math.max(0, FRESH_FOR_MS - age));
    return () => clearTimeout(timer);
  }, [service, shown, active, refreshedAt, refreshing, refreshOld, triedAt]);
}

export const connectedTo = <Id extends ServiceId>(service: Id, now: AppsNow | undefined) =>
  now?.connections.find((one): one is Extract<Connected, { service: Id }> => one.service === service);
