import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState, Keyboard, Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import type { DeviceConnection } from '../../data/connection';
import { isOver, needsPin, onComputer, type AppLock, type Ways } from '../../data/lock';
import { coverWhenAway, hideInRecents, uncover } from '../../data/recents';
import { useAccount } from '../../data/StoreProvider';
import { LockBackground, Logo, OverAll, useTheme } from '../../ui';
import { useHold } from '../opening/Opening';
import { ChoosePin } from './ChoosePin';
import { LockScreen } from './LockScreen';
import { LockSetup } from './LockSetup';
import { askReason } from './words';

interface Lock {
  lock: AppLock;
  settings: AppLock['now'];
  ways: Ways;
  /** The person proves who they are, for changing the lock. */
  confirm(): Promise<boolean>;
  /** Nothing when they go back. */
  choosePin(): Promise<string | undefined>;
}

const Context = createContext<Lock | undefined>(undefined);

/** Nothing where there is no lock, such as in a browser. */
export const useLock = () => useContext(Context);

/** Covers the app until the person proves who they are, and asks about it in the setup. */
export function LockProvider({ children }: { children: ReactNode }) {
  const { connection } = useAccount();
  if (connection.on !== 'device' || !connection.lock) return children;
  return (
    <Guard connection={connection} lock={connection.lock}>
      {children}
    </Guard>
  );
}

const ON_WEB = Platform.OS === 'web';
/** How often a computer looks whether nobody used Love for long enough. */
const LOOK_EVERY_MS = 5_000;

const NOTHING: Ways = { code: false };

type Over = { kind: 'confirm'; done(yes: boolean): void } | { kind: 'choose'; done(pin: string | undefined): void };

function Guard({ connection, lock, children }: { connection: DeviceConnection; lock: AppLock; children: ReactNode }) {
  const { system } = lock.owner;
  const settings = useSyncExternalStore(lock.subscribe, () => lock.now);
  const [locked, setLocked] = useState(settings.on);
  /** Nothing can be over the app yet. */
  const [opening, setOpening] = useState(settings.on);
  /** Each new number opens the window of the system by itself. */
  const [asks, setAsks] = useState(1);
  /** Another app is in front, or the phone shows its list of open apps. */
  const [away, setAway] = useState(false);
  const [over, setOver] = useState<Over>();
  const [ways, setWays] = useState<Ways>();
  const known = ways ?? NOTHING;
  /** The window of the system is open. Phones say that Love isn't in front then. */
  const asking = useRef(false);

  const look = async () => {
    // Without an answer there is still the PIN, and "device" says so when it is asked.
    const found = await lock.owner.look().catch(() => NOTHING);
    setWays(found);
    return found;
  };
  useEffect(() => void look(), []);
  // Without a lock, nothing waits for the device.
  const waiting = ways === undefined && (settings.on || settings.toAsk === true);
  useHold(waiting);
  useEffect(() => hideInRecents(settings.on), [settings.on]);
  // The lock itself can be seen at once.
  useEffect(() => coverWhenAway(settings.on && !locked), [settings.on, locked]);
  useEffect(() => {
    if (!locked) uncover();
  }, [locked]);

  const leftAt = useRef<number>(undefined);
  const ask = async (onlyBiometrics: boolean) => {
    if (asking.current) return 'no' as const;
    asking.current = true;
    try {
      const answer = await lock.owner.ask(askReason(system), onlyBiometrics);
      // The phone was put away while it asked.
      if (answer !== 'yes' && AppState.currentState === 'background') leftAt.current ??= Date.now();
      return answer;
    } finally {
      asking.current = false;
    }
  };

  /** Whoever has the passcode can take it away. So a device without one has nothing that this could ask for. */
  const askDevice = async (): Promise<'yes' | 'no' | 'unavailable'> => {
    const answer = await ask(false);
    if (answer !== 'unavailable') return answer;
    return (await look()).code ? 'unavailable' : 'yes';
  };

  // Phones: how long another app was in front.
  useEffect(() => {
    if (ON_WEB) return;
    const changed = AppState.addEventListener('change', (state) => {
      if (!lock.now.on || asking.current) {
        // The window of the system covered it too.
        if (state === 'active') uncover();
        return;
      }
      if (state !== 'active') {
        setAway(true);
        Keyboard.dismiss();
        if (state === 'background') leftAt.current ??= Date.now();
        return;
      }
      setAway(false);
      const left = leftAt.current;
      leftAt.current = undefined;
      if (left === undefined) return uncover();
      void look();
      // It stays covered until it is unlocked.
      if (isOver(left, Date.now(), lock.now.afterMs)) setLocked(true);
      else uncover();
      // It may be locked already, and the phone closed its window when it was put away.
      setAsks((count) => count + 1);
    });
    return () => changed.remove();
  }, [lock]);

  // Computers: how long nobody used Love. Another window in front doesn't count, because Love is still seen.
  useEffect(() => {
    if (!ON_WEB || !settings.on || locked) return;
    let used = Date.now();
    const check = () => {
      if (!isOver(used, Date.now(), lock.now.afterMs)) return false;
      // Nobody is there, so the system's window would only wait for no one.
      setAsks(0);
      setLocked(true);
      return true;
    };
    // First, because a computer that slept gets this before its timer.
    const use = () => void (check() || (used = Date.now()));
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const;
    for (const event of events) window.addEventListener(event, use, { capture: true, passive: true });
    const timer = setInterval(check, LOOK_EVERY_MS);
    return () => {
      for (const event of events) window.removeEventListener(event, use, { capture: true });
      clearInterval(timer);
    };
  }, [lock, settings.on, locked]);

  const unlock = () => {
    lock.forgive();
    setLocked(false);
    setOpening(false);
  };
  const close = () => setOver(undefined);
  const confirm = async () => {
    if (!lock.now.on) return true;
    if (!needsPin(lock.now)) return (await askDevice()) === 'yes';
    return new Promise<boolean>((done) => setOver({ kind: 'confirm', done }));
  };
  const choosePin = () => new Promise<string | undefined>((done) => setOver({ kind: 'choose', done }));

  if (waiting) return null;
  // Nothing of it is there before the setup is done.
  if (settings.toAsk && !settings.on) return <LockSetup lock={lock} ways={known} />;
  const screen = { connection, lock, ways: known, ask, askDevice };
  return (
    <Context.Provider value={{ lock, settings, ways: known, confirm, choosePin }}>
      {/* It opens its data under the lock, and is there at once after it. */}
      {/* Never collapsed: an open form would move in the views of Android when it is hidden, and come back over the lock. */}
      <View collapsable={false} style={[styles.app, locked && UNSEEN]} aria-hidden={locked} importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}>
        {children}
      </View>
      {locked || (away && !onComputer(system)) ? (
        // One for both, so that the app isn't seen between them.
        <OverAll label={locked ? 'Love is locked' : 'Love'} alone={opening}>
          {locked ? <LockScreen {...screen} asks={asks} onUnlocked={unlock} /> : <Cover />}
        </OverAll>
      ) : null}
      {locked ? null : over?.kind === 'confirm' ? (
        <OverAll
          label="Unlock Love"
          onBack={() => {
            close();
            over.done(false);
          }}
        >
          <LockScreen
            {...screen}
            asks={1}
            onUnlocked={() => {
              lock.forgive();
              close();
              over.done(true);
            }}
            onBack={() => {
              close();
              over.done(false);
            }}
          />
        </OverAll>
      ) : over?.kind === 'choose' ? (
        <OverAll
          label="Choose a PIN"
          onBack={() => {
            close();
            over.done(undefined);
          }}
        >
          <ChoosePin
            system={system}
            onChosen={async (pin) => {
              close();
              over.done(pin);
            }}
            onBack={() => {
              close();
              over.done(undefined);
            }}
          />
        </OverAll>
      ) : null}
    </Context.Provider>
  );
}

/** What the phone shows of Love among the open apps. */
function Cover() {
  const { scale } = useTheme();
  return (
    <View style={styles.cover}>
      <LockBackground />
      <Logo size={88 / scale} />
    </View>
  );
}

/** Also away from the keyboard and screen readers of a computer. */
const UNSEEN = (ON_WEB ? { visibility: 'hidden' } : { opacity: 0, pointerEvents: 'none' }) as ViewStyle;
const styles = StyleSheet.create({
  app: { flex: 1 },
  cover: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
