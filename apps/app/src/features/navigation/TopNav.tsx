import { formatMoney, type Money } from '@love/core';
import { Link, usePathname } from 'expo-router';
import { useRef, type ComponentRef, type RefObject } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useAccount } from '../../data/StoreProvider';
import { Icon, Logo, makeStyles, Press, radius, size, SlidingColor, space, Text, useTheme } from '../../ui';
import { colorsFor, DEFAULT_ACCENT } from '../../ui/colors';
import { useNavigationContext } from './NavigationProvider';
import { INCOME, INVESTMENTS, INVOICES, isAt, OVERVIEW, pressed, SERVER, SETTINGS, SPENDING, TAXES, type Place } from './places';

/** Six tiles fit beside each other from here. Narrower windows get two rows of three. */
const ONE_ROW_FROM = 1080;

/** On top of every wide screen: the places, with the number that matters most in each. Scrolls away with the page. */
export function TopNav() {
  const styles = useStyles();
  const path = usePathname();
  const { numbers } = useNavigationContext();
  const { people } = useAccount();
  const nav = useRef<ComponentRef<typeof View>>(null);
  const inTop = isAt(path, SETTINGS) || isAt(path, SERVER);
  return (
    <View ref={nav} style={styles.nav}>
      <View style={[styles.top, inTop && styles.over]}>
        <View style={styles.brand}>
          <Logo size={34} />
          <Text type="heading" role="none">
            Love
          </Text>
        </View>
        <View style={styles.circles}>
          {people && <Circle place={SERVER} nav={nav} />}
          <Circle place={SETTINGS} nav={nav} />
        </View>
      </View>
      <View role="navigation" aria-label="Main" style={[styles.tiles, !inTop && styles.over]}>
        <Tile place={OVERVIEW} number={numbers.freeMoney} nav={nav} />
        <Tile place={INCOME} nav={nav} />
        <Tile place={INVOICES} late={numbers.overdue > 0 ? `${numbers.overdue} overdue` : undefined} nav={nav} />
        <Tile place={TAXES} nav={nav} />
        <Tile place={SPENDING} number={numbers.spending} nav={nav} />
        <Tile place={INVESTMENTS} number={numbers.portfolio} nav={nav} />
      </View>
    </View>
  );
}

type Nav = RefObject<ComponentRef<typeof View> | null>;

function Circle({ place, nav }: { place: Place; nav: Nav }) {
  const styles = useStyles();
  const path = usePathname();
  const { jump, color } = useNavigationContext();
  const here = isAt(path, place);
  return (
    <View style={here && styles.over}>
      <Link href={place.href} onPress={pressed(place, path, jump)} asChild>
        <Press hover={here ? 'none' : 'edge'} role="link" aria-label={place.name} aria-current={here ? 'page' : undefined} style={styles.circle}>
          <SlidingColor place={place.href} here={here} whereabouts={color} inside={nav} style={styles.pill} />
          <Icon name={place.icon} color={here ? 'onInk' : 'ink'} />
        </Press>
      </Link>
    </View>
  );
}

function Tile({ place, number, late, nav }: { place: Place; number?: Money; late?: string; nav: Nav }) {
  const styles = useStyles();
  const path = usePathname();
  const { jump, color } = useNavigationContext();
  const here = isAt(path, place);
  const { scale, mode } = useTheme();
  // The color of the place that is open is as dark as the other mode is light.
  const lateColor = colorsFor(here ? (mode === 'dark' ? 'light' : 'dark') : mode, DEFAULT_ACCENT).loss;
  const oneRow = useWindowDimensions().width / scale >= ONE_ROW_FROM;
  return (
    <View style={[oneRow ? styles.sixth : styles.third, here && styles.over]}>
      <Link href={place.href} onPress={pressed(place, path, jump)} asChild>
        <Press hover={here ? 'none' : 'edge'} role="link" aria-current={here ? (path === place.href ? 'page' : 'true') : undefined} style={styles.tile}>
          <SlidingColor place={place.href} here={here} whereabouts={color} inside={nav} style={styles.ink} />
          <Icon name={place.icon} color={here ? 'onInk' : 'ink'} />
          <View style={styles.words}>
            <Text type="bodyStrong" color={here ? 'onInk' : number ? 'inkSoft' : 'ink'}>
              {place.name}
            </Text>
            {number && (
              <Text type="subheading" role="none" color={here ? 'onInk' : 'ink'} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(number)}
              </Text>
            )}
            {late !== undefined && (
              <Text type="bodyStrong" numberOfLines={1} adjustsFontSizeToFit style={{ color: lateColor }}>
                {late}
              </Text>
            )}
          </View>
        </Press>
      </Link>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => {
  const tile = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[12],
    minHeight: 74,
    paddingVertical: space[12],
    paddingHorizontal: space[16],
    borderRadius: radius.nav,
    backgroundColor: colors.card,
  } as const;
  const circle = { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.card } as const;
  return {
    nav: { gap: space[14], marginBottom: space[4] },
    top: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
    brand: { flexDirection: 'row', alignItems: 'center', gap: space[8], flex: 1 },
    circles: { flexDirection: 'row', gap: space[8] },
    circle,
    pill: { borderRadius: radius.pill, backgroundColor: colors.ink },
    // The color slides from one place to another, over what is between them.
    over: { zIndex: 1 },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space[12] },
    sixth: { flexGrow: 1, flexBasis: 0, minWidth: 0 },
    third: { flexGrow: 1, flexBasis: '30%', minWidth: 0 },
    tile,
    ink: { borderRadius: radius.nav, backgroundColor: colors.ink },
    words: { flex: 1 },
  };
});
