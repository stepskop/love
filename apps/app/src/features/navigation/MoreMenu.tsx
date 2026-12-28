import { Link, usePathname } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, PanResponder, Platform, Pressable, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue } from 'react-native-reanimated';

import { Icon, makeStyles, move, movedByBrowser, MOVE_MS, Press, radius, space, Text } from '../../ui';
import { useNavigationContext } from './NavigationProvider';
import { isAt, pressed, type Place } from './places';
import { IN_MENU } from './TabBar';

/** Pulled down this far, or this fast, the menu closes. */
const FAR = 0.3;
const FAST = 0.5;
/** After this many milliseconds without a move, the finger has stopped. */
const STOPPED_MS = 50;
const SCRIM = 0.55;
const ON_WEB = Platform.OS === 'web';

/** Over the screen of a phone and above its bar, which stays in reach. Slides up from there. */
export function MoreMenu() {
  const styles = useStyles();
  const path = usePathname();
  const { jump, numbers, menuOpen, setMenuOpen, barHeight } = useNavigationContext();
  const close = () => setMenuOpen(false);
  useClosing(menuOpen, close);
  const { there, pulled, sheet, menu, scrim, scrimView } = useSheet(menuOpen, close);
  if (!there) return null;

  const details: Record<string, string> = { Invoices: 'What is waiting and what is late', Taxes: numbers.taxes, Settings: 'Sync' };
  const row = (place: Place, last: boolean) => {
    const go = pressed(place, path, jump);
    return (
      <Link
        key={place.href}
        href={place.href}
        onPress={(event) => {
          if (pulled.current) return event.preventDefault();
          close();
          go?.(event);
        }}
        asChild
      >
        <Press hover="line" role="link" aria-current={isAt(path, place) ? 'page' : undefined} style={last ? styles.last : styles.row}>
          <Icon name={place.icon} color="inkSoft" />
          <View style={styles.words}>
            <Text type="subheading" role="none">
              {place.name}
            </Text>
            <Text type="small" color="inkMuted">
              {details[place.name]}
            </Text>
          </View>
          <Icon name="forward" />
        </Press>
      </Link>
    );
  };
  return (
    <View style={[styles.over, { bottom: barHeight }]} pointerEvents={menuOpen ? 'auto' : 'none'} aria-hidden={!menuOpen}>
      <Animated.View ref={scrimView} style={[styles.scrim, ON_WEB && movedByBrowser('opacity'), scrim]}>
        <Pressable role="button" aria-label="Close menu" onPress={close} style={styles.fill} />
      </Animated.View>
      <Animated.View {...sheet} role="menu" aria-label="More" style={[styles.menu, ON_WEB && movedByBrowser('transform'), menu]}>
        <View style={styles.handle} />
        {IN_MENU.map((place, i) => row(place, i === IN_MENU.length - 1))}
      </Animated.View>
    </View>
  );
}

/** The menu slides up and down, and a finger can pull it down. It is still there while it closes. */
function useSheet(open: boolean, close: () => void) {
  const [closing, setClosing] = useState(false);
  const wasOpen = useRef(open);
  if (wasOpen.current !== open) {
    wasOpen.current = open;
    setClosing(!open);
  }
  /** From 0, open, to 1, under the bar. */
  const down = useSharedValue(1);
  const calm = useReducedMotion();
  const height = useRef(1);
  const pulled = useRef(false);
  const movedAt = useRef(0);
  const [menuView, scrimView] = [useRef<ComponentRef<typeof View>>(null), useRef<ComponentRef<typeof View>>(null)];
  /** In a browser, the styles below move the menu, also while the app is busy opening a page. Not while a finger holds it. */
  const settle = (to: number) => {
    if (!ON_WEB) return void (down.value = move(to, () => to === 1 && setClosing(false)));
    follow(true);
    down.value = to;
  };
  const follow = (smooth: boolean) => {
    if (!ON_WEB) return;
    for (const { current } of [menuView, scrimView]) if (current) (current as unknown as HTMLElement).style.transitionDuration = smooth && !calm ? `${MOVE_MS}ms` : '0s';
  };
  useEffect(() => {
    settle(open ? 0 : 1);
    if (!ON_WEB || open) return;
    const gone = setTimeout(() => setClosing(false), calm ? 0 : MOVE_MS);
    return () => clearTimeout(gone);
  }, [open]);

  const latest = useRef({ close, settle, follow });
  latest.current = { close, settle, follow };
  const [{ panHandlers }] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => (pulled.current = false),
      onMoveShouldSetPanResponderCapture: (_, { dx, dy }) => dy > 6 && dy > Math.abs(dx),
      onPanResponderGrant: () => {
        pulled.current = true;
        latest.current.follow(false);
      },
      onPanResponderMove: (_, { dy }) => {
        movedAt.current = Date.now();
        down.value = Math.min(1, Math.max(0, dy / height.current));
      },
      onPanResponderRelease: (_, { dy, vy }) => {
        // `vy` stays at the speed of the last move, also when the finger then stops.
        const speed = Date.now() - movedAt.current < STOPPED_MS ? vy : 0;
        if (dy / height.current > FAR || speed > FAST) latest.current.close();
        else latest.current.settle(0);
      },
      onPanResponderTerminate: () => latest.current.settle(0),
    }),
  );
  return {
    there: open || closing,
    /** The finger pulled the menu, so it didn't press what is under it. */
    pulled,
    scrimView,
    sheet: { ref: menuView, ...panHandlers, onLayout: ({ nativeEvent }: LayoutChangeEvent) => void (height.current = nativeEvent.layout.height) },
    menu: useAnimatedStyle(() => ({ transform: [{ translateY: `${down.value * 100}%` }] })),
    scrim: useAnimatedStyle(() => ({ opacity: SCRIM * (1 - down.value) })),
  };
}

/** Escape, and the back button of Android. */
function useClosing(open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    if (ON_WEB) {
      const onKey = ({ key }: KeyboardEvent) => key === 'Escape' && close();
      document.addEventListener('keydown', onKey);
      return () => document.removeEventListener('keydown', onKey);
    }
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => back.remove();
  }, [open]);
}

const useStyles = makeStyles(({ colors }) => {
  const last = { flexDirection: 'row', alignItems: 'center', gap: space[14], minHeight: 64 } as const;
  return {
    over: { position: 'absolute', top: 0, left: 0, right: 0, justifyContent: 'flex-end', overflow: 'hidden' },
    scrim: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.scrim },
    fill: { flex: 1 },
    menu: { paddingTop: space[12], paddingBottom: space[8], paddingHorizontal: space[20], borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, backgroundColor: colors.card, ...(ON_WEB && ({ touchAction: 'none', userSelect: 'none' } as object)) },
    handle: { alignSelf: 'center', width: 40, height: 5, marginBottom: space[4], borderRadius: radius.bar, backgroundColor: colors.controlEdge },
    last,
    row: { ...last, borderBottomWidth: 1, borderBottomColor: colors.line },
    words: { flex: 1 },
  };
});
