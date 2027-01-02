import { formatMoney, type Money } from '@love/core';
import { Link, usePathname } from 'expo-router';
import { useLayoutEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Platform, StyleSheet, View, type DimensionValue, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useAccount } from '../../data/StoreProvider';
import { changedByBrowser, Icon, MAC_BUTTONS, makeStyles, MOVE_MS, Press, PRESSED_IN_TITLE_BAR, radius, scrollBarWidth, size, SlidingColor, space, Text, textTokens, TITLE_BAR, useTheme, WINDOW_BUTTONS } from '../../ui';
import { LogoInPlace } from '../opening/Opening';
import { useNavigationContext } from './NavigationProvider';
import { INCOME, INVESTMENTS, isAt, OVERVIEW, pressed, SERVER, SETTINGS, SPENDING, TAXES, type Place } from './places';

const ON_WEB = Platform.OS === 'web';
const TILES = [OVERVIEW, INCOME, TAXES, SPENDING, INVESTMENTS];
const LOGO = 34;
const ICON = 24;
/** A name and the number under it are this far from the middle of their tile. */
const HALF = textTokens.bodyStrong.lineHeight / 2;
const TILE = 74;
const SLIM = size.touch + 2 * space[8];
/** In the desktop app on Windows and on the Mac, the first row is the title bar: from edge to edge, and always as high as the slim bar. */
const IN_TITLE_BAR = TITLE_BAR > 0;
const TILES_TOP = IN_TITLE_BAR ? SLIM : space[16] + size.touch + space[14];
/** The scroll bar is beside the navigation, and under the buttons of the window. */
const SCROLL_BAR = 12;
/** Without the space under it, which is in the page. */
export const TOP_NAV = TILES_TOP + TILE;
/** While the page is under it, the tiles need some space too. */
const FULL = TOP_NAV + space[12];
/** How far the page has to be scrolled before the bar shrinks. Then the page fills all the room that the bar leaves. */
export const SHRINKS_AT = TOP_NAV - SLIM;
/** The logo and the round buttons step aside a little faster than the tiles go up, so no tile passes over them. */
const AHEAD = 0.7;
/** A number goes around its name: in this part of the time to the side, and a moment later up. */
const ASIDE = 0.4;
const LATER_MS = 35;
/** In the slim bar, a number is as big as small text. */
const SMALLER = textTokens.small.fontSize / textTokens.subheading.fontSize;

interface TopNavProps {
  /** One slim bar, with everything in one row. */
  slim: boolean;
  /** Whether the page is under it, and not only below. */
  over: boolean;
}

/**
 * On top of every wide screen: the places, with the number that matters most in each. In a browser and in the
 * desktop app it stays there while the page scrolls, and shrinks into a slim bar. Its tiles stay as wide as the page then, and only get lower. On a tablet it scrolls away.
 * On Windows and on the Mac, its first row is the title bar, beside the buttons of the window.
 */
export function TopNav({ slim: wanted, over }: TopNavProps) {
  const styles = useStyles();
  const path = usePathname();
  const { numbers } = useNavigationContext();
  const { people } = useAccount();
  const nav = useRef<ComponentRef<typeof View>>(null);
  const { slim, passed } = useShrinking(wanted, nav);
  const moves = useMoves(slim, passed);
  const inTop = isAt(path, SETTINGS) || isAt(path, SERVER);
  const room = useRoom(people !== undefined);
  const number: Partial<Record<string, Money>> = { [OVERVIEW.href]: numbers.freeMoney, [SPENDING.href]: numbers.spending, [INVESTMENTS.href]: numbers.portfolio };
  return (
    <View style={[styles.stays, ON_WEB && STICKY]}>
      <View testID="top-nav" style={[styles.bar, slim && styles.barSlim, moves('height')]}>
        <View style={[styles.line, over && styles.lineSeen, moves('opacity')]} />
        <View ref={nav} onLayout={({ nativeEvent }) => room.set('nav', nativeEvent.layout.width)} style={styles.nav}>
          <View style={[styles.top, slim && styles.topSlim, slim && room.top, inTop && styles.over, moves('left', 'right', 'top')]}>
            <View style={styles.brand}>
              <LogoInPlace size={LOGO} />
              <Text type="heading" role="none" aria-hidden={slim} style={[slim && styles.unseen, moves('opacity')]}>
                Love
              </Text>
            </View>
            <View style={styles.circles}>
              {people && <Circle place={SERVER} nav={nav} />}
              <Circle place={SETTINGS} nav={nav} />
              {WINDOW_BUTTONS > 0 && <View style={styles.divider} />}
            </View>
          </View>
          <View role="navigation" aria-label="Main" style={[styles.tiles, slim && styles.tilesSlim, slim && room.tiles, !inTop && styles.over, moves('left', 'right', 'top')]}>
            {TILES.map((place) => (
              <Tile key={place.href} place={place} number={number[place.href]} nav={nav} slim={slim} room={room} moves={moves} passed={passed} />
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

/** The line under the navigation goes on over the scroll bar, up to the edge of the window. The navigation itself is inside what scrolls, so it can't draw there. */
export function LineOverScrollBar({ slim, over }: TopNavProps) {
  const styles = useStyles();
  const calm = useReducedMotion();
  const width = ON_WEB ? scrollBarWidth() : 0;
  if (width === 0) return null;
  return <View testID="line-over-scroll-bar" style={[styles.beside, { width }, slim && styles.besideSlim, over && styles.lineSeen, !calm && changedByBrowser({ top: 1, opacity: AHEAD }, 0)]} />;
}

type Nav = RefObject<ComponentRef<typeof View> | null>;
type Moves = (...properties: ('left' | 'right' | 'top' | 'gap' | 'height' | 'padding-left' | 'border-radius' | 'color' | 'opacity')[]) => ViewStyle | false;

/**
 * Every page has its own navigation, but it should look like one that stays. So a new one starts as the last one
 * was, also when that one was still changing, and changes from there.
 */
function useShrinking(wanted: boolean, nav: Nav) {
  const { topNav } = useNavigationContext();
  const [now, setNow] = useState(() => {
    const { slim, at } = topNav.current;
    return { slim: performance.now() - at < MOVE_MS ? !slim : slim, passed: 0 };
  });
  useLayoutEffect(() => {
    const last = topNav.current;
    if (last.slim !== wanted) Object.assign(last, { slim: wanted, at: performance.now() });
    if (now.slim === wanted) return;
    nav.current?.getBoundingClientRect(); // The browser moves only what it has already placed somewhere.
    setNow({ slim: wanted, passed: performance.now() - last.at });
  }, [wanted]);
  return now;
}

/** The browser changes all sizes by itself, so it is smooth while a new page is being drawn. */
function useMoves(slim: boolean, passed: number): Moves {
  const calm = useReducedMotion();
  const across = slim ? AHEAD : 1;
  const down = slim ? 1 : AHEAD;
  const share = { left: across, right: across, gap: across, 'padding-left': across, top: down, height: down, 'border-radius': 1, color: AHEAD, opacity: AHEAD };
  return (...properties) => ON_WEB && !calm && changedByBrowser(Object.fromEntries(properties.map((one) => [one, share[one]])), passed);
}

type Room = ReturnType<typeof useRoom>;

/** Where everything is in the slim bar, and whether the numbers fit there. Either all of them are shown or none. */
function useRoom(server: boolean) {
  const { scale } = useTheme();
  const { topNav } = useNavigationContext();
  const { widths } = topNav.current;
  const [, measured] = useState(0);
  const px = (value: number) => value * scale;
  const buttons = (server ? 2 * size.touch + space[8] : size.touch) + (WINDOW_BUTTONS > 0 ? 2 * space[8] + 1 : 0);
  // Beside the page if there is room, and otherwise at the edges of the window.
  const { left: logoAt, right: buttonsAt } = IN_TITLE_BAR ? besideWindow(scale) : { left: space[16], right: space[16] };
  const left = logoAt + LOGO + space[16];
  const right = buttonsAt + buttons + space[12];
  const edge = (value: number) => `max(${px(value)}px, ${beside(scale)})` as DimensionValue;
  const aside = (value: number, by: number) => `max(${px(value)}px, calc(${beside(scale)} - ${px(by)}px))` as DimensionValue;
  const nav = (widths.get('nav') ?? 0) / scale;
  const page = Math.max(space[20], (nav - size.page) / 2);
  const tile = (nav - Math.max(left, page) - Math.max(right, page) - (TILES.length - 1) * space[12]) / TILES.length;
  const needed = (place: Place) => {
    const [name, number] = [widths.get(place.href), widths.get(numberOf(place))];
    return name === undefined || number === undefined ? 0 : 2 * space[14] + ICON + 2 * space[8] + (name + number * SMALLER) / scale;
  };
  return {
    top: !IN_TITLE_BAR && { left: aside(logoAt, LOGO + space[16]), right: aside(buttonsAt, buttons + space[12]) },
    tiles: { left: edge(left), right: edge(right) },
    fits: TILES.every((place) => needed(place) <= tile),
    widthOf: (what: string) => widths.get(what),
    set(what: string, width: number) {
      if (widths.get(what) === width) return;
      widths.set(what, width);
      measured((times) => times + 1);
    },
  };
}
const numberOf = (place: Place) => `${place.href} number`;

function Circle({ place, nav }: { place: Place; nav: Nav }) {
  const styles = useStyles();
  const path = usePathname();
  const { jump, color, top } = useNavigationContext();
  const here = isAt(path, place);
  return (
    <View style={here && styles.over}>
      <Link href={place.href} onPress={pressed(place, path, jump, (stays) => top.current.go?.(stays))} asChild>
        <Press hover={here ? 'none' : 'shade'} role="link" aria-label={place.name} aria-current={here ? 'page' : undefined} style={styles.circle}>
          <SlidingColor place={place.href} here={here} whereabouts={color} inside={nav} style={styles.pill} />
          <Icon name={place.icon} color={here ? 'onInk' : 'ink'} />
        </Press>
      </Link>
    </View>
  );
}

interface TileProps {
  place: Place;
  number?: Money;
  nav: Nav;
  slim: boolean;
  room: Room;
  moves: Moves;
  passed: number;
}

function Tile({ place, number, nav, slim, room, moves, passed }: TileProps) {
  const styles = useStyles();
  const { scale } = useTheme();
  const path = usePathname();
  const calm = useReducedMotion();
  const { jump, color, top } = useNavigationContext();
  const here = isAt(path, place);
  const hidden = slim && !room.fits;
  const atSide = slim && room.fits && { left: (room.widthOf(place.href) ?? 0) + space[8] * scale, transform: [{ scale: SMALLER }] };
  // To the side first when it shrinks, and last when it grows.
  const moved =
    ON_WEB &&
    !calm &&
    (slim
      ? changedByBrowser({ color: AHEAD, opacity: ASIDE, left: ASIDE, transform: ASIDE, top: 1 }, passed, { top: LATER_MS })
      : changedByBrowser({ color: AHEAD, opacity: AHEAD, left: ASIDE, transform: ASIDE, top: ASIDE }, passed, { left: LATER_MS, transform: LATER_MS }));
  return (
    <View style={[styles.place, slim && styles.placeSlim, here && styles.over, moves('height')]}>
      <Link href={place.href} onPress={pressed(place, path, jump, (stays) => top.current.go?.(stays))} asChild>
        <Press
          hover={here ? 'none' : 'edge'}
          role="link"
          aria-current={here ? (path === place.href ? 'page' : 'true') : undefined}
          style={StyleSheet.flatten([styles.tile, slim && styles.tileSlim])} // Link can't pass on a list.
        >
          <SlidingColor place={place.href} here={here} whereabouts={color} inside={nav} style={[styles.ink, slim && styles.inkSlim, moves('border-radius')]} />
          <View style={[styles.inside, slim && styles.insideSlim, moves('padding-left', 'gap')]}>
            <Icon name={place.icon} color={here ? 'onInk' : 'ink'} />
            <View style={styles.words}>
              <Text
                type="bodyStrong"
                color={here ? 'onInk' : number && !hidden ? 'inkSoft' : 'ink'}
                numberOfLines={1}
                onLayout={({ nativeEvent }) => room.set(place.href, Math.ceil(nativeEvent.layout.width))}
                style={[styles.name, number && !slim && styles.nameOver, moved]}
              >
                {place.name}
              </Text>
              {number && (
                <View
                  onLayout={({ nativeEvent }) => ON_WEB && room.set(numberOf(place), Math.ceil(nativeEvent.layout.width))}
                  style={[styles.number, atSide && styles.numberSlim, atSide, hidden && styles.unseen, moved]}
                >
                  <Text type="subheading" role="none" color={here ? 'onInk' : 'ink'} numberOfLines={1} adjustsFontSizeToFit={!ON_WEB}>
                    {formatMoney(number)}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </Press>
      </Link>
    </View>
  );
}

/** React Native doesn't know it, and browsers do. It takes no room, because the page leaves it. */
const STICKY = { position: 'sticky', height: 0 } as unknown as ViewStyle;

/** The tiles are as wide as the page under them. In a title bar, the first row is as wide as the window. Tablets can't calculate it, so there the navigation itself is as wide as the page. */
const beside = (scale: number) => (ON_WEB ? (`max(${space[20] * scale}px, calc((100% - ${size.page * scale}px) / 2))` as DimensionValue) : space[20]);
/** How far the logo and the round buttons are from the edges of a title bar. The buttons of a window aren't scaled. */
const besideWindow = (scale: number) => ({
  left: MAC_BUTTONS > 0 ? MAC_BUTTONS / scale : space[16],
  right: WINDOW_BUTTONS > 0 ? (WINDOW_BUTTONS - SCROLL_BAR) / scale : space[4],
});

const useStyles = makeStyles(({ colors, scale }) => {
  const { left, right } = IN_TITLE_BAR ? besideWindow(scale) : { left: beside(scale), right: beside(scale) };
  const circle = { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill } as const;
  return {
    stays: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
    bar: { position: 'absolute', top: 0, left: 0, right: 0, height: FULL, backgroundColor: colors.page },
    barSlim: { height: SLIM },
    line: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1, backgroundColor: colors.buttonQuiet, opacity: 0 },
    lineSeen: { opacity: 1 },
    beside: { position: 'absolute', right: 0, top: FULL - 1, height: 1, backgroundColor: colors.buttonQuiet, opacity: 0, pointerEvents: 'none' },
    besideSlim: { top: SLIM - 1 },
    nav: { flex: 1, ...(!ON_WEB && { width: '100%', maxWidth: size.page + 2 * space[20], alignSelf: 'center' }) },
    top: { position: 'absolute', top: IN_TITLE_BAR ? space[8] : space[16], left, right, flexDirection: 'row', alignItems: 'center', gap: space[16], pointerEvents: 'box-none' },
    topSlim: { top: space[8] },
    brand: { flexDirection: 'row', alignItems: 'center', gap: space[8], flex: 1, pointerEvents: 'none' },
    unseen: { opacity: 0 },
    circles: { flexDirection: 'row', alignItems: 'center', gap: space[8], ...PRESSED_IN_TITLE_BAR },
    circle,
    divider: { width: 1, height: space[20], marginRight: space[8], backgroundColor: colors.buttonQuiet },
    pill: { borderRadius: radius.pill, backgroundColor: colors.ink },
    // The color slides from one place to another, over what is between them.
    over: { zIndex: 1 },
    tiles: { position: 'absolute', top: TILES_TOP, left: beside(scale), right: beside(scale), flexDirection: 'row', gap: space[12], pointerEvents: 'box-none' },
    tilesSlim: { top: space[8] },
    place: { height: TILE, minWidth: 0, flexGrow: 1, flexBasis: 0, ...PRESSED_IN_TITLE_BAR },
    placeSlim: { height: size.touch },
    tile: { flex: 1, borderRadius: radius.nav, backgroundColor: colors.card },
    tileSlim: { borderRadius: radius.field },
    ink: { borderRadius: radius.nav, backgroundColor: colors.ink },
    inkSlim: { borderRadius: radius.field },
    inside: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[12], paddingLeft: space[16], overflow: 'hidden' },
    insideSlim: { gap: space[8], paddingLeft: space[14] },
    words: { flex: 1, alignItems: 'flex-start' },
    name: { flexShrink: 0, top: 0 },
    nameOver: { top: -HALF },
    number: { position: 'absolute', top: HALF, left: 0, transformOrigin: '0 50%', ...(!ON_WEB && { right: 0 }) },
    numberSlim: { top: 0 },
  };
});
