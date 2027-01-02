import { formatMoney, type Money } from '@love/core';
import { Link, usePathname } from 'expo-router';
import { useLayoutEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Platform, StyleSheet, View, type DimensionValue, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useAccount } from '../../data/StoreProvider';
import { changedByBrowser, Icon, MAC_BUTTONS, makeStyles, MOVE_MS, Press, PRESSED_IN_TITLE_BAR, radius, scrollBarWidth, size, SlidingColor, space, Text, textTokens, TITLE_BAR, WINDOW_BUTTONS } from '../../ui';
import { LogoInPlace } from '../opening/Opening';
import { useNavigationContext } from './NavigationProvider';
import { INCOME, INVESTMENTS, isAt, OVERVIEW, pressed, SERVER, SETTINGS, SPENDING, TAXES, type Place } from './places';

const ON_WEB = Platform.OS === 'web';
const TILES = [OVERVIEW, INCOME, TAXES, SPENDING, INVESTMENTS];
const LOGO = 34;
const ICON = 24;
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
/** One direction is a little ahead of the other, so the first tile passes beside the logo and not over it. */
const AHEAD = 0.7;

interface TopNavProps {
  /** One slim bar without the numbers. */
  slim: boolean;
  /** Whether the page is under it, and not only below. */
  over: boolean;
}

/**
 * On top of every wide screen: the places, with the number that matters most in each. In a browser and in the
 * desktop app it stays there while the page scrolls, and shrinks into a slim bar. On a tablet it scrolls away.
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
  const number: Partial<Record<string, Money>> = { [OVERVIEW.href]: numbers.freeMoney, [SPENDING.href]: numbers.spending, [INVESTMENTS.href]: numbers.portfolio };
  return (
    <View style={[styles.stays, ON_WEB && STICKY]}>
      <View testID="top-nav" style={[styles.bar, slim && styles.barSlim, moves('height')]}>
        <View style={[styles.line, over && styles.lineSeen, moves('opacity')]} />
        <View ref={nav} style={styles.nav}>
          <View style={[styles.top, slim && styles.topSlim, inTop && styles.over, moves('top')]}>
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
          <View role="navigation" aria-label="Main" style={[styles.tiles, slim && styles.tilesSlim, !inTop && styles.over, moves('left', 'top', 'gap')]}>
            {TILES.map((place) => (
              <Tile key={place.href} place={place} number={number[place.href]} nav={nav} slim={slim} moves={moves} />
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
type Moves = (...properties: ('left' | 'top' | 'gap' | 'width' | 'height' | 'padding-left' | 'border-radius' | 'color' | 'opacity')[]) => ViewStyle | false;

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
  const share = { left: across, width: across, gap: across, 'padding-left': across, top: down, height: down, 'border-radius': 1, color: AHEAD, opacity: AHEAD };
  return (...properties) => ON_WEB && !calm && changedByBrowser(Object.fromEntries(properties.map((one) => [one, share[one]])), passed);
}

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

function Tile({ place, number, nav, slim, moves }: { place: Place; number?: Money; nav: Nav; slim: boolean; moves: Moves }) {
  const styles = useStyles();
  const path = usePathname();
  const { jump, color, top, topNav } = useNavigationContext();
  const { names } = topNav.current;
  const [name, setName] = useState(names.get(place.href));
  const here = isAt(path, place);
  return (
    <View style={[styles.place, slim && styles.placeSlim, slim && name !== undefined && { width: styles.aroundName.width + name }, here && styles.over, moves('width', 'height')]}>
      <Link href={place.href} onPress={pressed(place, path, jump, (stays) => top.current.go?.(stays))} asChild>
        <Press
          hover={here ? 'none' : slim ? 'shade' : 'edge'}
          role="link"
          aria-current={here ? (path === place.href ? 'page' : 'true') : undefined}
          style={StyleSheet.flatten([styles.tile, slim && styles.tileSlim])} // Link can't pass on a list.
        >
          <SlidingColor place={place.href} here={here} whereabouts={color} inside={nav} style={[styles.ink, slim && styles.inkSlim, moves('border-radius')]} />
          <View style={[styles.inside, slim && styles.insideSlim, moves('padding-left', 'gap')]}>
            <Icon name={place.icon} color={here ? 'onInk' : slim ? 'inkSoft' : 'ink'} />
            <View style={styles.words}>
              <Text
                type="bodyStrong"
                color={here ? 'onInk' : number || slim ? 'inkSoft' : 'ink'}
                numberOfLines={1}
                onLayout={({ nativeEvent }) => {
                  const width = Math.ceil(nativeEvent.layout.width) + 1; // Rounded, and it must never be cut off.
                  names.set(place.href, width);
                  setName(width);
                }}
                style={[styles.name, moves('color')]}
              >
                {place.name}
              </Text>
              {number && (
                <View style={[styles.number, slim && styles.numberSlim, moves('height', 'opacity')]}>
                  <Text type="subheading" role="none" color={here ? 'onInk' : 'ink'} numberOfLines={1} adjustsFontSizeToFit={!ON_WEB} style={ON_WEB && UNCUT}>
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
/** Without dots at the end while its tile gets narrower. */
const UNCUT = { textOverflow: 'clip' } as object;

const useStyles = makeStyles(({ colors, scale }) => {
  const circle = { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill } as const;
  const gaps = (TILES.length - 1) * space[12] * scale;
  // A share of the room can't grow or shrink smoothly, and a width can.
  const share = { width: `calc((100% - ${gaps}px) / ${TILES.length})` as DimensionValue };
  // The tiles are as wide as the page under them, and the first row is as wide as the window.
  const beside = IN_TITLE_BAR ? (`max(${space[20] * scale}px, calc((100% - ${size.page * scale}px) / 2))` as DimensionValue) : space[20];
  const left = MAC_BUTTONS > 0 ? MAC_BUTTONS / scale : IN_TITLE_BAR ? space[16] : space[20];
  const right = WINDOW_BUTTONS > 0 ? (WINDOW_BUTTONS - SCROLL_BAR) / scale : MAC_BUTTONS > 0 ? space[4] : space[20];
  return {
    stays: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
    bar: { position: 'absolute', top: 0, left: 0, right: 0, height: FULL, backgroundColor: colors.page },
    barSlim: { height: SLIM },
    line: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1, backgroundColor: colors.buttonQuiet, opacity: 0 },
    lineSeen: { opacity: 1 },
    beside: { position: 'absolute', right: 0, top: FULL - 1, height: 1, backgroundColor: colors.buttonQuiet, opacity: 0, pointerEvents: 'none' },
    besideSlim: { top: SLIM - 1 },
    nav: { flex: 1, width: '100%', maxWidth: IN_TITLE_BAR ? '100%' : size.page + 2 * space[20], alignSelf: 'center' },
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
    tiles: { position: 'absolute', top: TILES_TOP, left: beside, right: beside, flexDirection: 'row', gap: space[12], pointerEvents: 'box-none' },
    tilesSlim: { top: space[8], left: left + LOGO + space[16], gap: space[4] },
    place: { height: TILE, minWidth: 0, ...PRESSED_IN_TITLE_BAR, ...(ON_WEB ? share : { flexGrow: 1, flexBasis: 0 }) },
    placeSlim: { height: size.touch },
    aroundName: { width: 2 * space[14] + ICON + space[8] },
    tile: { flex: 1, borderRadius: radius.nav, backgroundColor: colors.card },
    tileSlim: { borderRadius: radius.pill, backgroundColor: 'transparent' },
    ink: { borderRadius: radius.nav, backgroundColor: colors.ink },
    inkSlim: { borderRadius: radius.pill },
    inside: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[12], paddingLeft: space[16], overflow: 'hidden' },
    insideSlim: { gap: space[8], paddingLeft: space[14] },
    words: { flex: 1, alignItems: 'flex-start' },
    name: { flexShrink: 0 },
    number: { height: textTokens.subheading.lineHeight, overflow: 'hidden' },
    numberSlim: { height: 0, opacity: 0 },
  };
});
