import { useIsFocused } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeStatus } from '../../data/describe';
import { messageOf, useStatus } from '../../data/StoreProvider';
import { fade, makeStyles, move, NoticeBar, scrollBarWidth, space, useTheme, type NoticeBarProps } from '../../ui';

/** Long enough to read it and reach "Undo". It starts again after the mouse or the keyboard was on it. */
const SHOWN_MS = 10_000;
/** How far it rises while it appears. */
const RISE = 16;

interface Removed {
  /** "Base pay", or "The correction in January". */
  name: string;
  /** What that means. */
  note?: string;
  undo(): Promise<void>;
}

interface Notices {
  /** Says what was removed, and offers to undo it. Returns how to take the offer back. */
  showRemoved(removed: Removed): () => void;
  /** Why what is on the screen can be old. Stays until it is set to nothing. */
  setProblem(problem: string | undefined): void;
}

interface Shown {
  notice?: NoticeBarProps;
  /** Gone by itself after a while. */
  passing: boolean;
  hide(): void;
  /** How much the page needs at its end, so that what stays there doesn't cover its last line. */
  room: number;
  setHeight(height: number): void;
}

const Context = createContext<Notices | undefined>(undefined);
const ShownContext = createContext<Shown | undefined>(undefined);

function useShown(): Shown {
  const shown = useContext(ShownContext);
  if (!shown) throw new Error('Put a NoticeProvider around the screens');
  return shown;
}

export function useNotices(): Notices {
  const notices = useContext(Context);
  if (!notices) throw new Error('Put a NoticeProvider around the screens');
  return notices;
}

export const useNoticeRoom = (): number => useShown().room;

/** Shows at the bottom why the data of this page couldn't be read again. */
export function useProblemNotice(problem: string | undefined): void {
  const { setProblem } = useNotices();
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused || problem === undefined) return;
    setProblem(problem);
    return () => setProblem(undefined);
  }, [focused, problem]);
}

/** One notice for all pages, so none of them moves when it comes or goes. */
export function NoticeProvider({ children }: { children: ReactNode }) {
  const status = useStatus();
  const [problem, setProblem] = useState<string>();
  const [passing, setPassing] = useState<NoticeBarProps>();
  const [height, setHeight] = useState(0);

  const hide = useCallback(() => setPassing(undefined), []);
  const showRemoved = useCallback(({ name, note, undo }: Removed) => {
    let taken = false;
    const show = (text: string, alert: boolean) => setPassing((last = { text, alert, action: { label: 'Undo', onPress } }));
    let last: NoticeBarProps | undefined;
    const takeBack = () => {
      taken = true;
      setPassing((now) => (now === last ? undefined : now));
    };
    const onPress = () => {
      if (taken) return;
      taken = true;
      undo().then(takeBack, (reason) => {
        taken = false;
        show(`${name} was not brought back. ${messageOf(reason)}`, true);
      });
    };
    show(`${name} was removed.${note === undefined ? '' : ` ${note}`}`, false);
    return takeBack;
  }, []);

  const lasting = status?.kind === 'offline' ? describeStatus(status) : problem;
  const value = useMemo(() => ({ showRemoved, setProblem }), []);
  const shown = useMemo<Shown>(
    () => ({
      notice: passing ?? (lasting === undefined ? undefined : { text: lasting, alert: true }),
      passing: passing !== undefined,
      hide,
      room: lasting === undefined ? 0 : height,
      setHeight,
    }),
    [passing, lasting, height],
  );
  return (
    <Context.Provider value={value}>
      <ShownContext.Provider value={shown}>{children}</ShownContext.Provider>
    </Context.Provider>
  );
}

/** Over the bottom of the page, and on phones above the bar. */
export function NoticePlace() {
  const styles = useStyles();
  const { wide } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { notice, passing, hide, setHeight } = useShown();
  // While it leaves, it still says what it said.
  const [last, setLast] = useState(notice);
  if (notice && notice !== last) setLast(notice);
  const here = notice !== undefined;
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!passing || held) return;
    const timer = setTimeout(hide, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [notice, passing, held]);

  const seen = useSharedValue(0);
  const risen = useSharedValue(0);
  const current = useRef(here);
  current.current = here;
  useLayoutEffect(() => {
    seen.value = fade(here ? 1 : 0);
    risen.value = move(here ? 1 : 0, () => {
      if (!current.current) setLast(undefined);
    });
    // What is gone can't say that the mouse left it.
    if (!here) setHeld(false);
  }, [here]);
  const moving = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ translateY: (1 - risen.value) * RISE }] }));
  return (
    // Always there, because a screen reader only says what changes in something it knows.
    <View aria-live="polite" style={[styles.place, { right: scrollBarWidth() }, wide && { paddingBottom: Math.max(bottom, space[20]) }]}>
      {last && (
        <Animated.View
          style={[moving, !here && styles.leaving]}
          onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
        >
          <NoticeBar {...last} />
        </Animated.View>
      )}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  place: { position: 'absolute', left: 0, bottom: 0, alignItems: 'center', paddingHorizontal: space[16], paddingBottom: space[12], pointerEvents: 'box-none' },
  leaving: { pointerEvents: 'none' },
}));
