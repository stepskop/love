import { formatMoney, planYear, type Money } from '@love/core';
import { Link, usePathname } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { today } from '../../data/today';
import { Icon, Logo, makeStyles, radius, size, space, Text } from '../../ui';
import { useNavigationContext } from './NavigationProvider';
import { INCOME, INVESTMENTS, INVOICES, isAt, OVERVIEW, pressed, SETTINGS, SPENDING, TAXES, type Place } from './places';

/** Six tiles fit beside each other from here. Narrower windows get two rows of three. */
const ONE_ROW_FROM = 1080;

/** On top of every wide screen: the places, with the number that matters most in each. Scrolls away with the page. */
export function TopNav() {
  const styles = useStyles();
  const path = usePathname();
  const { jump, numbers } = useNavigationContext();
  const atSettings = isAt(path, SETTINGS);
  return (
    <View style={styles.nav}>
      <View style={styles.top}>
        <View style={styles.brand}>
          <Logo size={34} />
          <Text type="heading" role="none">
            Love
          </Text>
        </View>
        <Text type="bodyStrong">{planYear(today())} plan</Text>
        <Link href={SETTINGS.href} onPress={pressed(SETTINGS, path, jump)} asChild>
          <Pressable role="link" aria-label={SETTINGS.name} aria-current={atSettings ? 'page' : undefined} style={atSettings ? styles.settingsHere : styles.settings}>
            <Icon name={SETTINGS.icon} color={atSettings ? 'onInk' : 'ink'} />
          </Pressable>
        </Link>
      </View>
      <View role="navigation" aria-label="Main" style={styles.tiles}>
        <Tile place={OVERVIEW} number={numbers.freeMoney} />
        <Tile place={INCOME} />
        <Tile place={INVOICES} />
        <Tile place={TAXES} />
        <Tile place={SPENDING} number={numbers.spending} />
        <Tile place={INVESTMENTS} />
      </View>
    </View>
  );
}

function Tile({ place, number }: { place: Place; number?: Money }) {
  const styles = useStyles();
  const path = usePathname();
  const { jump } = useNavigationContext();
  const here = isAt(path, place);
  const oneRow = useWindowDimensions().width >= ONE_ROW_FROM;
  return (
    <View style={oneRow ? styles.sixth : styles.third}>
      <Link href={place.href} onPress={pressed(place, path, jump)} asChild>
        <Pressable role="link" aria-current={here ? 'page' : undefined} style={here ? styles.here : styles.tile}>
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
          </View>
        </Pressable>
      </Link>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => {
  // Link can't pass on a list of styles to what is inside it, so the ones for `here` repeat the others.
  const tile = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[12],
    minHeight: 74,
    paddingVertical: space[12],
    paddingHorizontal: space[16],
    borderRadius: radius.row,
    backgroundColor: colors.card,
  } as const;
  const settings = { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.card } as const;
  return {
    nav: { gap: space[14], marginBottom: space[4] },
    top: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
    brand: { flexDirection: 'row', alignItems: 'center', gap: space[8], flex: 1 },
    settings,
    settingsHere: { ...settings, backgroundColor: colors.ink },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space[12] },
    sixth: { flexGrow: 1, flexBasis: 0, minWidth: 0 },
    third: { flexGrow: 1, flexBasis: '30%', minWidth: 0 },
    tile,
    here: { ...tile, backgroundColor: colors.ink },
    words: { flex: 1 },
  };
});
