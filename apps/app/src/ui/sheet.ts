import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { PanResponder, Platform, type LayoutChangeEvent, type View } from 'react-native';
import { useReducedMotion, useSharedValue } from 'react-native-reanimated';

import { MOVE_MS } from './between';
import { move } from './motion';

/** Pulled down this far, or this fast, a pull-up closes. */
const FAR = 0.3;
const FAST = 0.5;
/** After this many milliseconds without a move, the finger has stopped. */
const STOPPED_MS = 50;
const ON_WEB = Platform.OS === 'web';

/**
 * Something that comes up over the screen, and that a finger can pull down. In a browser, the styles of
 * the two views need `movedByBrowser`, so that they move while the app is busy.
 */
export function useSheet(open: boolean, close: () => void) {
  const [closing, setClosing] = useState(false);
  const wasOpen = useRef(open);
  if (wasOpen.current !== open) {
    wasOpen.current = open;
    setClosing(!open);
  }
  const down = useSharedValue(1);
  const calm = useReducedMotion();
  const height = useRef(1);
  const pulled = useRef(false);
  const movedAt = useRef(0);
  const startY = useRef(0);
  const [sheetView, veilView] = [useRef<ComponentRef<typeof View>>(null), useRef<ComponentRef<typeof View>>(null)];
  const settle = (to: number) => {
    if (!ON_WEB) return void (down.value = move(to, () => to === 1 && setClosing(false)));
    follow(true);
    down.value = to;
  };
  /** Not smooth while a finger holds it. */
  const follow = (smooth: boolean) => {
    if (!ON_WEB) return;
    for (const { current } of [sheetView, veilView]) if (current) (current as unknown as HTMLElement).style.transitionDuration = smooth && !calm ? `${MOVE_MS}ms` : '0s';
  };
  useEffect(() => {
    settle(open ? 0 : 1);
    if (!ON_WEB || open) return;
    const gone = setTimeout(() => setClosing(false), calm ? 0 : MOVE_MS);
    return () => clearTimeout(gone);
  }, [open]);

  /** Not from `dy`, which leaves out the first move. That one is long when the phone is busy. */
  const partDown = (y: number) => Math.min(1, Math.max(0, (y - startY.current) / height.current));
  const latest = useRef({ close, settle, follow });
  latest.current = { close, settle, follow };
  const [{ panHandlers }] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponderCapture: ({ nativeEvent }) => {
        startY.current = nativeEvent.pageY;
        return (pulled.current = false);
      },
      onMoveShouldSetPanResponderCapture: (_, { dx, dy }) => dy > 6 && dy > Math.abs(dx),
      onPanResponderGrant: (_, { moveY }) => {
        pulled.current = true;
        latest.current.follow(false);
        down.value = partDown(moveY);
      },
      onPanResponderMove: (_, { moveY }) => {
        movedAt.current = Date.now();
        down.value = partDown(moveY);
      },
      onPanResponderRelease: (_, { moveY, vy }) => {
        // `vy` stays at the speed of the last move, also when the finger then stops.
        const speed = Date.now() - movedAt.current < STOPPED_MS ? vy : 0;
        if (partDown(moveY) > FAR || speed > FAST) latest.current.close();
        else latest.current.settle(0);
      },
      // Safari selects text while a finger or the mouse moves, and that would let go of it.
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => latest.current.settle(0),
    }),
  );
  return {
    /** From 0, open, to 1, away. */
    down,
    /** Also while it closes. */
    there: open || closing,
    /** A finger pulled it, so it didn't press what is under it. */
    pulled,
    /** Sends it away from where it is now. `then` is called when it is gone. Only on phones, where nothing else can show it leaving. */
    sendAway: (then: () => void) => void (down.value = move(1, then)),
    /** Puts it back up, when it was pulled down and then didn't close. */
    back: () => latest.current.settle(0),
    sheetView,
    veilView,
    panHandlers,
    onLayout: ({ nativeEvent }: LayoutChangeEvent) => void (height.current = nativeEvent.layout.height),
  };
}
