import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Keyboard, Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { between, COUNT_MS, FADE_MS, MOVE_MS } from './between';
import { withGone, type Entry } from './folding';
import { space } from './tokens';

// All motion in the app comes from here, with the times and rules of the design system. When the
// device asks for less motion, everything ends up in its place at once: withTiming does that by itself.

const CURVE = [0.16, 1, 0.3, 1] as const;
const slowingDown = Easing.bezier(...CURVE);
const curve = Easing.bezierFn(...CURVE);

/** Something changes place or size. `onEnd` isn't called when another move takes over. */
export const move = (to: number, onEnd?: () => void) =>
  withTiming(to, { duration: MOVE_MS, easing: slowingDown }, (finished) => {
    'worklet';
    if (finished && onEnd) scheduleOnRN(onEnd);
  });

const startingSlowly = Easing.bezier(0.4, 0, 0.6, 1);

/**
 * For a form that leaves together with the keyboard of an iPhone. That is a longer way, and the app is busy in the
 * first frames. With `move`, which is fastest at the start, the form would be half gone in the next one.
 */
export const leaveWithKeyboard = (to: number, onEnd: () => void) =>
  withTiming(to, { duration: MOVE_MS, easing: startingSlowly }, (finished) => {
    'worklet';
    if (finished) scheduleOnRN(onEnd);
  });

/** Something appears or goes away. */
export const fade = (to: number) => withTiming(to, { duration: FADE_MS, easing: slowingDown });

/** Close to how the keyboard of an iPhone moves. */
const asKeyboard = Easing.bezier(0.38, 0.7, 0.125, 1);

/**
 * How much of the screen the keyboard of an iPhone covers, while it moves too. `KeyboardAvoidingView` is there
 * at once, which shows when something else moves as well. Stays as it is while `held`. 0 everywhere else.
 */
export function useKeyboard(held: RefObject<boolean>): SharedValue<number> {
  const height = useSharedValue(0);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const to = (next: number, duration: number) => {
      if (!held.current) height.value = withTiming(next, { duration, easing: asKeyboard });
    };
    const events = [
      Keyboard.addListener('keyboardWillShow', ({ duration, endCoordinates }) => to(endCoordinates.height, duration)),
      Keyboard.addListener('keyboardWillHide', ({ duration }) => to(0, duration)),
    ];
    return () => events.forEach((event) => event.remove());
  }, []);
  return height;
}

/** Styles for a move that the browser does by itself, also while the app is busy. Not used on phones, which do that with `move`. */
export const movedByBrowser = (property: 'transform' | 'opacity' | 'transform, opacity') =>
  ({ transitionProperty: property, transitionDuration: `${MOVE_MS}ms`, transitionTimingFunction: `cubic-bezier(${CURVE.join(', ')})`, willChange: property }) as ViewStyle;

/** The same for something that appears or goes away. */
export const fadedByBrowser: ViewStyle = { ...movedByBrowser('opacity'), transitionDuration: `${FADE_MS}ms` } as ViewStyle;

/**
 * Styles for sizes and places that the browser changes by itself. Each property gets its share of the time of a
 * move, so 1 is all of it. A view that takes over from another one goes on after the `passed` ms of that one. What is in `later` starts that many ms after the rest.
 */
export const changedByBrowser = (shares: Record<string, number>, passed = 0, later: Record<string, number> = {}) =>
  ({
    transitionProperty: Object.keys(shares).join(', '),
    transitionDuration: Object.values(shares).map((share) => `${MOVE_MS * share}ms`).join(', '),
    transitionTimingFunction: `cubic-bezier(${CURVE.join(', ')})`,
    transitionDelay: Object.keys(shares).map((one) => `${(later[one] ?? 0) - Math.round(passed)}ms`).join(', '),
  }) as ViewStyle;

/** How far a move is after a part of its time. */
export const partOfMove = (time: number) => (time >= 1 ? 1 : curve(Math.max(0, time)));

/** The browser moves `element` by itself, as if that had started `passed` ms ago. */
export function movedOnWeb(element: HTMLElement, steps: Keyframe[], passed: number): Animation {
  // Without `fill`, Safari shows a place from the middle of the way for a frame when the move is over.
  const one = element.animate(steps, { duration: MOVE_MS, easing: `cubic-bezier(${CURVE.join(', ')})`, fill: 'forwards' });
  one.currentTime = passed;
  one.onfinish = () => one.cancel();
  return one;
}

/** A page that appears in a browser from `x`, which it left `passed` ms ago. The browser moves it by itself. */
export function appearOnWeb(view: unknown, x: number, passed: number) {
  const easing = `cubic-bezier(${CURVE.join(', ')})`;
  const element = view as HTMLElement;
  const moves = [
    element.animate([{ transform: `translateX(${x}px)` }, { transform: 'none' }], { duration: MOVE_MS, easing }),
    element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing }),
  ];
  for (const one of moves) one.currentTime = passed;
}

/** The browser moves `view` off the screen, after the app took it away. It moves a copy, which can't be pressed or read out. */
export function goAwayOnWeb(view: unknown, { sheet, veil }: { sheet: unknown; veil: unknown }, away: Keyframe) {
  if (Platform.OS !== 'web' || !view) return;
  const real = view as HTMLElement;
  const copy = real.cloneNode(true) as HTMLElement;
  const [from, to] = [real, copy].map((one) => [...one.querySelectorAll<HTMLElement>('*')]) as [HTMLElement[], HTMLElement[]];
  const over = document.createElement('div');
  over.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;pointer-events:none';
  over.setAttribute('aria-hidden', 'true');
  over.inert = true;
  over.append(copy);
  for (const one of to) for (const name of ['id', 'aria-labelledby', 'aria-describedby', 'aria-label', 'role']) one.removeAttribute(name);
  document.body.append(over);
  from.forEach((one, i) => {
    if (one.scrollTop > 0) to[i]!.scrollTop = one.scrollTop;
    if (one instanceof HTMLSelectElement) (to[i] as HTMLSelectElement).value = one.value;
  });
  const timing = { duration: MOVE_MS, easing: `cubic-bezier(${CURVE.join(', ')})`, fill: 'forwards' } as const;
  const play = (part: unknown, last: Keyframe) => {
    // Where it is now, which is lower when a finger pulled it.
    const { transform, opacity } = getComputedStyle(part as HTMLElement);
    const one = to[from.indexOf(part as HTMLElement)]!;
    one.style.transition = 'none';
    return one.animate([{ transform, opacity }, last], timing);
  };
  play(veil, { opacity: 0 });
  // Not after a fixed time, because a busy phone starts later, and would then show nothing of it.
  play(sheet, away).onfinish = () => requestAnimationFrame(() => over.remove());
}

let browserMoved = -Infinity;
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('popstate', () => (browserMoved = performance.now()), true);
  for (const input of ['pointerdown', 'keydown']) window.addEventListener(input, () => (browserMoved = -Infinity), true);
}
/**
 * Whether the browser itself went back or forward just now. A button in the app changes the page first, and the
 * browser follows. A slow phone needs a while to draw the page, so this stays true until something is pressed.
 */
export const byGesture = () => Platform.OS === 'web' && performance.now() - browserMoved < 1000;

/** A number that moves to `target` whenever that changes, from where it is. It starts there too, unless `from` says otherwise. */
export function useMoved(target: number, from = target): SharedValue<number> {
  const value = useSharedValue(from);
  const goal = useRef(from);
  useLayoutEffect(() => {
    if (goal.current === target) return;
    goal.current = target;
    value.value = move(target);
  }, [target]);
  return value;
}

/** The number to show while an amount counts to `to`. */
export function useCount(to: number): number {
  const calm = useReducedMotion();
  const now = useRef(to);
  const [shown, setShown] = useState(now.current);
  useLayoutEffect(() => {
    const from = now.current;
    const show = (minor: number) => {
      now.current = minor;
      setShown(minor);
    };
    if (from === to || calm) return show(to);
    let started: number | undefined;
    let frame = requestAnimationFrame(function step(time) {
      started ??= time;
      const part = Math.min(1, (time - started) / COUNT_MS);
      show(between(from, to, part === 1 ? 1 : curve(part)));
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [to, calm]);
  return calm ? to : shown;
}

/** Fades in when it is added to the screen. */
export function FadeIn({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const seen = useSharedValue(0);
  useEffect(() => void (seen.value = fade(1)), []);
  return <Animated.View style={[style, useAnimatedStyle(() => ({ opacity: seen.value }))]}>{children}</Animated.View>;
}

const TURN_MS = 900;

/** Turns while the app waits for an answer, and then ends the turn it is in. */
export function Turning({ on, children }: { on: boolean; children: ReactNode }) {
  const calm = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (!on || calm) return;
    turn.value = 0;
    turn.value = withRepeat(withTiming(1, { duration: TURN_MS, easing: Easing.linear }), -1);
    return () => void (turn.value = withTiming(1, { duration: (1 - turn.value) * TURN_MS, easing: Easing.linear }));
  }, [on, calm]);
  return <Animated.View style={useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }))}>{children}</Animated.View>;
}

interface UnfoldingProps {
  /** Whether it was added just now. */
  unfold: boolean;
  onHeight(height: number): void;
  children: ReactNode;
}

/** As high as what is inside. A line that is added gets there smoothly. */
function Unfolding({ unfold, onHeight, children }: UnfoldingProps) {
  const calm = useReducedMotion();
  const [unfolds] = useState(unfold && !calm);
  const frame = useRef<ComponentRef<typeof View>>(null);
  const inside = useRef<ComponentRef<typeof View>>(null);
  const height = useSharedValue(unfolds ? 0 : AUTO);
  const seen = useSharedValue(unfolds ? 0 : 1);

  useLayoutEffect(() => {
    if (!unfolds) return;
    // In a browser, a new view is drawn once before its first move starts. A browser would also scroll when the page gets longer for a moment.
    if (Platform.OS === 'web' && frame.current) (frame.current as unknown as HTMLElement).style.height = '0px';
    const to = inside.current!.getBoundingClientRect().height;
    // A screen under another one has no height.
    if (to === 0) {
      height.value = AUTO;
      seen.value = 1;
      return;
    }
    seen.value = fade(1);
    height.value = move(to, () => (height.value = AUTO));
  }, []);

  const outside = useAnimatedStyle(() => (height.value === AUTO ? { height: 'auto', overflow: 'visible' } : { height: height.value, overflow: 'hidden' }));
  const appearing = useAnimatedStyle(() => ({ opacity: seen.value }));
  return (
    <Animated.View ref={frame} style={[ROOM, outside]}>
      <Animated.View
        ref={inside}
        onLayout={({ nativeEvent }) => onHeight(nativeEvent.layout.height)}
        style={appearing}
      >
        {children}
      </Animated.View>
    </Animated.View>
  );
}

const AUTO = -1;
/** Rows have a color that is wider than they are, and it must not be cut off. */
const ROOM: ViewStyle = { marginHorizontal: -space[12], paddingHorizontal: space[12] };

/** Lines under each other. One that is added later unfolds, and the space of a removed one closes. Each needs a key. */
export function FoldingList({ children }: { children: ReactNode }) {
  const lines = new Map(Children.toArray(children).map((line) => [String((line as { key?: unknown }).key), line]));
  const [entries, setEntries] = useState<Entry[]>(() => [...lines.keys()].map((key) => ({ key, gone: false })));
  const heights = useRef(new Map<string, number>());
  const started = useRef(false);
  useEffect(() => void (started.current = true), []);

  const here = entries.filter(({ gone }) => !gone).map(({ key }) => key);
  if (here.join('\n') !== [...lines.keys()].join('\n')) setEntries(withGone(entries, [...lines.keys()]));

  const close = useCallback((key: string) => setEntries((all) => all.filter((entry) => entry.key !== key || !entry.gone)), []);
  return entries.map(({ key, gone }) =>
    gone ? (
      <Closing key={`gone ${key}`} from={heights.current.get(key) ?? 0} onEnd={() => close(key)} />
    ) : (
      <Unfolding key={key} unfold={started.current} onHeight={(height) => heights.current.set(key, height)}>
        {lines.get(key)}
      </Unfolding>
    ),
  );
}

function Closing({ from, onEnd }: { from: number; onEnd(): void }) {
  const height = useSharedValue(from);
  useLayoutEffect(() => void (height.value = move(0, onEnd)), []);
  return <Animated.View aria-hidden style={useAnimatedStyle(() => ({ height: height.value }))} />;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What the color of the current place needs to slide between places, also when each page has its own navigation. */
export interface Whereabouts {
  /** Where the color is now. */
  now?: () => Box | undefined;
  /** Where each place is. A page that is only opening can't be measured. */
  places: Map<string, Box>;
}

interface SlidingProps {
  place: string;
  here: boolean;
  whereabouts: Whereabouts;
  /** What the places are measured from, because the page can be scrolled. */
  inside: RefObject<ComponentRef<typeof View> | null>;
  style: StyleProp<ViewStyle>;
  /**
   * What is in the place, in the colors it has on this one, and laid out the same. It can only be seen where the color
   * already is. Under it is the place as it looks without the color, so it can always be read.
   */
  children?: ReactNode;
}

/**
 * The color behind the current place. When another place becomes the current one, it slides there. Each place has one:
 * before what is in it, or after it with `children`.
 */
export function SlidingColor({ place, here, whereabouts, inside, style, children }: SlidingProps) {
  const own = useRef<ComponentRef<typeof View>>(null);
  const measure = () => {
    const [mine, all] = [own.current, inside.current].map((view) => view?.getBoundingClientRect());
    if (mine && all && mine.width > 0) whereabouts.places.set(place, { x: mine.x - all.x, y: mine.y - all.y, width: mine.width, height: mine.height });
    return whereabouts.places.get(place);
  };
  return (
    <View ref={own} onLayout={measure} aria-hidden style={[FILL, !children && UNDER]}>
      {here && (
        <Arriving whereabouts={whereabouts} measure={measure} style={style}>
          {children}
        </Arriving>
      )}
    </View>
  );
}

const FILL: ViewStyle = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, pointerEvents: 'none' };
/** What else is in the place is over it, also an icon in a browser. */
const UNDER: ViewStyle = { zIndex: -1 };
const CUT: ViewStyle = { overflow: 'hidden' };
const NOWHERE = { left: 0, top: 0, right: 0, bottom: 0 };

/** How far each side of `from` is from the same side of `to`. */
const sides = (from: Box, to: Box) => {
  const [left, top] = [from.x - to.x, from.y - to.y];
  return { left, top, right: to.width - from.width - left, bottom: to.height - from.height - top };
};

/**
 * Where the color comes from is known before the places change, and how far away that is only after it: in `TabBar`,
 * the new place gets wider and can move. So the color comes in a second step. Both are drawn in the same frame.
 */
type ArrivingProps = Pick<SlidingProps, 'whereabouts' | 'style' | 'children'> & { measure(): Box | undefined };

function Arriving(props: ArrivingProps) {
  const { whereabouts, measure } = props;
  const calm = useReducedMotion();
  const [from] = useState(() => (calm ? undefined : whereabouts.now?.()));
  const [by, setBy] = useState(from ? undefined : NOWHERE);
  useLayoutEffect(() => {
    if (!from) return;
    const to = measure();
    setBy(to ? sides(from, to) : NOWHERE);
  }, []);
  return by && <Color {...props} by={by} />;
}

/** Starts `by` away from its place, and slides there. */
function Color({ by, whereabouts, measure, style, children }: ArrivingProps & { by: typeof NOWHERE }) {
  const away = useSharedValue(by === NOWHERE ? 0 : 1);
  useLayoutEffect(() => {
    if (by !== NOWHERE) away.value = move(0);
    whereabouts.now = () => {
      const box = measure(); // The place itself can be moving too.
      if (!box) return;
      const part = away.value;
      const { left, top, right, bottom } = by;
      return { x: box.x + left * part, y: box.y + top * part, width: box.width - (left + right) * part, height: box.height - (top + bottom) * part };
    };
  }, []);
  const moved = useAnimatedStyle(() => ({ left: by.left * away.value, top: by.top * away.value, right: by.right * away.value, bottom: by.bottom * away.value }));
  // Stays over the place while the color around it moves.
  const still = useAnimatedStyle(() => ({ left: -by.left * away.value, top: -by.top * away.value, right: -by.right * away.value, bottom: -by.bottom * away.value }));
  return (
    <Animated.View style={[FILL, style, children !== undefined && CUT, moved]}>
      {children !== undefined && <Animated.View style={[FILL, still]}>{children}</Animated.View>}
    </Animated.View>
  );
}
