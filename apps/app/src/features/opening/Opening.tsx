import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue } from 'react-native-reanimated';

import { Button, fade, fadedByBrowser, Logo, makeStyles, move, MOVE_MS, movedByBrowser, OPENING_MS, space, Text, useTheme } from '../../ui';

/** The size on the launch screen of phones in `app.json`, in pixels. One takes over from the other without a jump. */
const LOGO = 88;
/** Words come only after this time. Before it they would be gone before anyone could read them. */
const SLOW_MS = 1000;
const ON_WEB = Platform.OS === 'web';

interface Problem {
  error: string;
  tryAgain(): void;
}

interface Opening {
  /** The logo stays until everything that holds it has let go. Returns how to let go. */
  hold(): () => void;
  setProblem(problem: Problem | undefined): void;
  /** Whether the app is on the screen, and the logo in its place. */
  done: boolean;
  /** The logo at the top of the page, where this one moves to. Phones have none. */
  place: RefObject<ComponentRef<typeof View> | null>;
}

const Context = createContext<Opening | undefined>(undefined);

export function useOpening(): Opening {
  const opening = useContext(Context);
  if (!opening) throw new Error('Put an OpeningProvider around the app');
  return opening;
}

/** The logo at the top of the page. It isn't there until the one over the app has moved to it. */
export function LogoInPlace({ size }: { size: number }) {
  const styles = useStyles();
  const { done, place } = useOpening();
  return (
    <View ref={place} style={!done && styles.unseen}>
      <Logo size={size} />
    </View>
  );
}

/** Keeps the logo on the screen while `waiting`, when the app starts. Does nothing later. */
export function useHold(waiting: boolean): void {
  const { hold } = useOpening();
  useLayoutEffect(() => (waiting ? hold() : undefined), [waiting, hold]);
}

/** While the data of the whole app can't be shown yet. Draws nothing, because the logo is over it. */
export function Unopened({ error, tryAgain }: { error: string | undefined; tryAgain(): void }) {
  const { setProblem } = useOpening();
  useHold(true);
  useLayoutEffect(() => {
    setProblem(error === undefined ? undefined : { error, tryAgain });
    return () => setProblem(undefined);
  }, [error]);
  return null;
}

/** In a page that has no data yet. */
export function Waiting({ error }: { error: string | undefined }) {
  const { done } = useOpening();
  const slow = useSlow();
  useHold(error === undefined);
  return <Text role="status">{error ?? (done && slow ? STILL : '')}</Text>;
}

const STILL = 'Still opening your data…';

function useSlow(): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return slow;
}

/** Shows the logo over the app while it starts, for at least `OPENING_MS`. Then the logo moves to its place in the navigation, or fades out where there is none. */
export function OpeningProvider({ children }: { children: ReactNode }) {
  const [holding, setHolding] = useState(0);
  const [problem, setProblem] = useState<Problem>();
  const [longEnough, setLongEnough] = useState(false);
  const [done, setDone] = useState(false);
  const place = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    const timer = setTimeout(() => setLongEnough(true), OPENING_MS);
    return () => clearTimeout(timer);
  }, []);
  const hold = useCallback(() => {
    setHolding((count) => count + 1);
    return () => setHolding((count) => count - 1);
  }, []);
  // Once it leaves, it doesn't come back for a page that waits.
  const [leaving, setLeaving] = useState(false);
  if (longEnough && holding === 0 && !leaving) setLeaving(true);
  const value = useMemo(() => ({ hold, setProblem, done, place }), [hold, done]);
  return (
    <Context.Provider value={value}>
      {children}
      {!done && <Cover leaving={leaving} problem={problem} place={place} onGone={() => setDone(true)} />}
    </Context.Provider>
  );
}

interface CoverProps {
  leaving: boolean;
  problem: Problem | undefined;
  place: Opening['place'];
  onGone(): void;
}

function Cover({ leaving, problem, place, onGone }: CoverProps) {
  const styles = useStyles();
  const { scale } = useTheme();
  const calm = useReducedMotion();
  const slow = useSlow();
  const logo = useRef<ComponentRef<typeof View>>(null);
  const seen = useSharedValue(1);
  const moved = useSharedValue(0);
  const way = useSharedValue<{ x: number; y: number; scale: number } | undefined>(undefined);

  useLayoutEffect(() => {
    if (!leaving) return;
    if (calm) return onGone();
    const [from, to] = [logo.current, place.current].map((view) => view?.getBoundingClientRect());
    if (from && to && to.width > 0) way.value = { x: to.x + to.width / 2 - from.x - from.width / 2, y: to.y + to.height / 2 - from.y - from.height / 2, scale: to.width / from.width };
    seen.value = ON_WEB ? 0 : fade(0);
    moved.value = ON_WEB ? 1 : move(1);
    return afterMove(logo.current, onGone);
  }, [leaving]);

  const fading = useAnimatedStyle(() => ({ opacity: seen.value }));
  const moving = useAnimatedStyle(() => {
    const to = way.value;
    if (!to) return { opacity: seen.value, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
    const part = moved.value;
    return { opacity: 1, transform: [{ translateX: to.x * part }, { translateY: to.y * part }, { scale: 1 + (to.scale - 1) * part }] };
  });
  const words = problem?.error ?? (slow && !leaving ? STILL : '');
  return (
    // The app under it can be used from the moment it is there.
    <View testID="opening" style={[styles.all, leaving && styles.leaving]}>
      <Animated.View style={[styles.page, ON_WEB && fadedByBrowser, fading]} />
      <Animated.View ref={logo} style={[ON_WEB && movedByBrowser('transform, opacity'), moving]}>
        <Logo size={LOGO / scale} />
      </Animated.View>
      {/* Not in the way of the logo, which stays in the middle. */}
      <View style={styles.under}>
        <Text role={problem ? 'alert' : 'status'} style={styles.words}>
          {words}
        </Text>
        {problem && (
          <View>
            <Button label="Try again" onPress={problem.tryAgain} />
          </View>
        )}
      </View>
    </View>
  );
}

/** Calls `onEnd` once the logo is in its place. Returns how to stop waiting. */
function afterMove(logo: unknown, onEnd: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  const end = () => {
    clearTimeout(timer);
    onEnd();
  };
  const nextFrame = (then: () => void) => (frame = requestAnimationFrame(then));
  // A busy browser starts the move later than the app asks for it, so the browser says when it is over. Then the logo is drawn in its place once more, before the one in the page takes over.
  const over = () => nextFrame(() => nextFrame(end));
  const element = ON_WEB ? (logo as HTMLElement | null) : null;
  element?.addEventListener('transitionend', over, { once: true });
  // From the first frame of the move, which is later on a busy device. A browser says nothing when there was nothing to move.
  nextFrame(() => (timer = setTimeout(end, element ? 4 * MOVE_MS : MOVE_MS)));
  return () => {
    element?.removeEventListener('transitionend', over);
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}

const useStyles = makeStyles(({ colors, scale }) => ({
  all: { ...StyleSheet.absoluteFill, zIndex: 2, alignItems: 'center', justifyContent: 'center' },
  unseen: { opacity: 0 },
  leaving: { pointerEvents: 'none' },
  page: { ...StyleSheet.absoluteFill, backgroundColor: colors.page },
  under: { position: 'absolute', top: '50%', left: 0, right: 0, alignItems: 'center', gap: space[16], paddingHorizontal: space[16], paddingTop: LOGO / 2 / scale + space[20] },
  words: { textAlign: 'center' },
}));
