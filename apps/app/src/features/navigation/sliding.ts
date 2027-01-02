import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { PanResponder, Platform, useWindowDimensions, type View } from 'react-native';
import { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, type SharedValue } from 'react-native-reanimated';

import { byGesture, move, MOVE_MS, movedOnWeb, partOfMove, useTheme } from '../../ui';
import { orderOf } from './places';

import { tell } from '../../ui/tell';

const ON_WEB = Platform.OS === 'web';
/** Past this part of the screen, or this fast, a finger opens the page beside. */
const FAR = 0.4;
const FAST = 0.3;
/** After this many milliseconds without a move, the finger has stopped. */
const STOPPED_MS = 50;
/** So much follows a finger that pulls where no page is. */
const STIFF = 0.2;
/** A phone is busy for a moment when the next page comes in after a tap. Without the wait, most of the way would be over in the first frame. */
const COMES_IN_MS = 16;
/** A page that a finger opened has this long to come in after the slide. After that, it didn't open, and the slide goes back. */
const LATE_MS = 1000;

interface PageViews {
  title: RefObject<ComponentRef<typeof View> | null>;
  content: RefObject<ComponentRef<typeof View> | null>;
}

/**
 * Pages stand beside each other. Each one that can be seen has a place, and `at` is the place in the middle of the
 * screen, also between two of them. A page gets its place when it comes in, so any two can be beside each other.
 */
export interface Sliding {
  at: SharedValue<number>;
  places: SharedValue<Record<string, number>>;
  /** Without motion, a page is just there. */
  moves: boolean;
  /** In a browser, which moves the pages by itself. Returns how to take it back. */
  add(name: string, views: PageViews): () => void;
  /** Something in the page needs the finger that came down just now for itself. */
  keep(): void;
}

/** Around each place, with the name of its screen. */
export const SlidingPage = createContext<{ name: string; sliding: Sliding; here: boolean } | undefined>(undefined);

/** How far a page is from the middle. Undefined when it has no place, so it can't be seen. */
const awayFrom = (at: number, place: number | undefined, moves: boolean) => {
  'worklet';
  return !moves ? 0 : place === undefined ? undefined : place - at;
};

/** For the title, and for the page that scrolls behind it. Only the second one moves. */
export function useSlidingStyles() {
  const { name, sliding, here } = useContext(SlidingPage)!;
  const { at, places, moves, add } = sliding;
  const { width } = useWindowDimensions();
  const views: PageViews = { title: useRef(null), content: useRef(null) };
  useLayoutEffect(() => (ON_WEB ? add(name, views) : undefined), [name, add]);
  // Titles don't move or fade. Only the current page has one, because that page is over the others.
  const title = { opacity: here || !moves ? 1 : 0 };
  // It reads the shared values itself. Reanimated doesn't see the ones that a function in it reads, and would draw only one frame.
  const content = useAnimatedStyle(() => {
    const by = awayFrom(at.value, places.value[name], moves);
    return { opacity: by === undefined ? 0 : 1, transform: [{ translateX: (by ?? 0) * width }] };
  });
  return { views, title: !ON_WEB && title, content: !ON_WEB && content };
}

interface Options {
  here: string;
  /** The pages a finger can pull in, from the left and from the right. */
  beside: [string | undefined, string | undefined];
  go(name: string): void;
}

/** Slides from one place to the next by itself, and in the phone apps also with a finger. */
export function useSliding(options: Options) {
  const { here } = options;
  const { wide } = useTheme();
  const { width } = useWindowDimensions();
  const moves = !useReducedMotion() && !wide;
  const [seen, setSeen] = useState<string[]>([]);
  const [last, setLast] = useState(here);
  // The page that leaves can be seen from the first frame on.
  if (last !== here) {
    setLast(here);
    setSeen(moves && !byGesture() ? [...new Set([...seen, last])] : []);
  }
  const at = useSharedValue(0);
  const places = useSharedValue<Record<string, number>>({ [here]: 0 });
  // What `places` has, and where `at` goes, without asking the other thread.
  const own = useRef({ places: { [here]: 0 } as Record<string, number>, to: 0, before: here, opening: false, late: undefined as ReturnType<typeof setTimeout> | undefined });
  const browser = useBrowserSliding(own, width);

  const place = (next: Record<string, number>) => {
    own.current.places = next;
    places.value = next;
  };
  const said = (what: string) => tell(`${what} at=${at.value.toFixed(3)} to=${own.current.to} here=${here} places=${JSON.stringify(own.current.places)}`);
  const beat = useSharedValue(0);
  useEffect(() => {
    let moved = 0;
    const timer = setInterval(() => {
      said(`beat moved=${moved}`);
      moved = 0;
      beat.value = move(beat.value > 0.5 ? 0 : 1, () => (moved += 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [here]);
  /** Gives `name` a place beside `next`. What can be seen there has to go. */
  const putBeside = (name: string, next: string, way: number) => {
    const to = own.current.places[next]! + way;
    place({ ...Object.fromEntries(Object.entries(own.current.places).filter(([other, one]) => one !== to && other !== name)), [name]: to });
  };
  const follow = (to: number) => {
    clearTimeout(own.current.late);
    own.current.to = to;
    if (ON_WEB) browser.put(to);
    else at.value = to;
  };
  const settle = (to: number, wait = 0) => {
    clearTimeout(own.current.late);
    own.current.to = to;
    said(`settle ${to}`);
    if (ON_WEB) browser.slide(to, () => latest.current.rest());
    else at.value = withDelay(wait, move(to, () => latest.current.rest()));
  };
  /** Alone in the middle. */
  const rest = () => {
    const mine = own.current.places[here] ?? 0;
    said('rest');
    const { opening } = own.current;
    own.current.opening = false;
    if (own.current.to !== mine) {
      // A busy phone can be done with the slide before the page it opened is the current one. Going back at once would flicker.
      if (opening) own.current.late = setTimeout(() => latest.current.rest(), LATE_MS);
      else settle(mine);
      return;
    }
    place({ [here]: mine });
    setSeen([]);
  };

  useLayoutEffect(() => {
    const { before } = own.current;
    own.current.before = here;
    if (before === here) return;
    // Phones have their own animation for going back in the browser. Two would play.
    if (!moves || byGesture()) {
      place({ [here]: 0 });
      return follow(0);
    }
    if (own.current.places[here] === undefined) putBeside(here, before, orderOf(here) < orderOf(before) ? -1 : 1);
    const to = own.current.places[here]!;
    if (own.current.to !== to) settle(to, COMES_IN_MS);
  }, [here]);
  useLayoutEffect(() => {
    if (moves) return;
    place({ [here]: 0 });
    follow(0);
    setSeen([]);
  }, [moves]);

  const finger = useRef({ x: 0, from: 0, movedAt: 0, blocked: false, alone: false });
  const latest = useRef({ ...options, width, moves, rest, settle, follow, putBeside, said });
  latest.current = { ...options, width, moves, rest, settle, follow, putBeside, said };
  const [{ panHandlers }] = useState(() => {
    const placeOf = (name: string | undefined) => (name === undefined ? undefined : own.current.places[name]);
    const pull = (x: number) => {
      const { here, beside, width, follow } = latest.current;
      const middle = placeOf(here)!;
      const [first, end] = [placeOf(beside[0]) ?? middle, placeOf(beside[1]) ?? middle];
      const to = finger.current.from - (x - finger.current.x) / width;
      follow(to < first ? first - (first - to) * STIFF : to > end ? end + (to - end) * STIFF : to);
    };
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: ({ nativeEvent }) => {
        const { beside, moves } = latest.current;
        const { pageX, touches } = nativeEvent;
        const blocked = !moves || touches.length > 1;
        // Nothing is beside this page. The finger is still taken, or it would press what is under it.
        const alone = beside.every((name) => name === undefined);
        finger.current = { ...finger.current, x: pageX, blocked, alone };
        latest.current.said(`start x=${pageX} touches=${touches.length} blocked=${blocked} alone=${alone}`);
        return false;
      },
      onMoveShouldSetPanResponderCapture: ({ nativeEvent }, { dx, dy }) =>
        !finger.current.blocked && nativeEvent.touches.length === 1 && Math.abs(dx) > 8 && Math.abs(dx) > 1.5 * Math.abs(dy),
      onPanResponderGrant: (_, { moveX }) => {
        latest.current.said('Grant');
        if (finger.current.alone) return;
        const { here, beside, putBeside } = latest.current;
        clearTimeout(own.current.late);
        finger.current.from = at.value;
        for (const [i, name] of beside.entries()) if (name !== undefined) putBeside(name, here, i === 0 ? -1 : 1);
        setSeen((before) => [...new Set([...before, ...beside.filter((name) => name !== undefined)])]);
        if (moveX > 0) pull(moveX);
      },
      onPanResponderMove: (_, { moveX }) => {
        if (finger.current.alone) return;
        finger.current.movedAt = Date.now();
        pull(moveX);
      },
      onPanResponderRelease: (_, { moveX, vx }) => {
        latest.current.said('Release');
        if (finger.current.alone) return;
        const { here, beside, settle, go } = latest.current;
        const middle = placeOf(here)!;
        const part = finger.current.from - (moveX - finger.current.x) / latest.current.width - middle;
        // `vx` stays at the speed of the last move, also when the finger then stops.
        const speed = Date.now() - finger.current.movedAt < STOPPED_MS ? -vx : 0;
        const way = Math.sign(part);
        const next = beside[way < 0 ? 0 : 1];
        const opens = next !== undefined && speed * way > -FAST && (Math.abs(part) > FAR || speed * way > FAST);
        own.current.opening = opens;
        settle(opens ? placeOf(next)! : middle);
        if (opens) go(next);
      },
      // A list that already scrolls keeps the finger. It says so only after the grant, and then neither a release nor a
      // terminate comes. Without this, the page would stay beside its place, with the next one over it, taking every touch.
      onPanResponderReject: () => {
        latest.current.said('Reject');
        if (finger.current.alone) return;
        finger.current.blocked = true;
        const { here, settle, follow } = latest.current;
        follow(finger.current.from);
        settle(placeOf(here)!);
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => {
        latest.current.said('Terminate');
        if (!finger.current.alone) latest.current.settle(placeOf(latest.current.here)!);
      },
    });
  });
  // Only for the apps. In a browser, a finger on the side goes back, and sideways it may be meant for the page.
  const fingers = !ON_WEB && !wide && panHandlers;
  const sliding = useMemo<Sliding>(() => ({ at, places, moves, add: browser.add, keep: () => void (finger.current.blocked = true) }), [moves]);
  return { sliding, seen, fingers };
}

/** Browsers move pages by themselves, so it stays smooth while the next one is drawn. */
function useBrowserSliding(own: RefObject<{ places: Record<string, number> }>, width: number) {
  const size = useRef(width);
  size.current = width;
  const [sliding] = useState(() => {
    const pages = new Map<PageViews, string>();
    /** It is on its way from one place to another since `since`, or stands where both are. */
    let way = { from: 0, to: 0, since: -Infinity };
    let moving: Animation[] = [];
    let end: ReturnType<typeof setTimeout> | undefined;
    const now = () => way.from + (way.to - way.from) * partOfMove((performance.now() - way.since) / MOVE_MS);
    const draw = (name: string, views: PageViews) => {
      const mine = own.current.places[name];
      const passed = performance.now() - way.since;
      const [title, content] = [views.title, views.content].map((view) => view.current as unknown as HTMLElement | null);
      // The title changes as soon as the page is on its way.
      if (title) title.style.opacity = mine === way.to ? '1' : '0';
      if (!content) return;
      content.style.opacity = mine === undefined ? '0' : '1';
      if (mine === undefined) return;
      const look = (by: number) => ({ transform: by === 0 ? 'none' : `translateX(${by * size.current}px)` });
      Object.assign(content.style, look(mine - way.to));
      if (passed < MOVE_MS && way.from !== way.to) moving.push(movedOnWeb(content, [look(mine - way.from), look(mine - way.to)], passed));
    };
    const drawAll = () => {
      for (const one of moving) one.cancel();
      moving = [];
      clearTimeout(end);
      for (const [views, name] of pages) draw(name, views);
    };
    return {
      put(to: number) {
        way = { from: to, to, since: -Infinity };
        drawAll();
      },
      slide(to: number, then: () => void) {
        way = { from: now(), to, since: performance.now() };
        drawAll();
        end = setTimeout(then, MOVE_MS);
      },
      add(name: string, views: PageViews) {
        pages.set(views, name);
        draw(name, views);
        return () => void pages.delete(views);
      },
    };
  });
  return sliding;
}
