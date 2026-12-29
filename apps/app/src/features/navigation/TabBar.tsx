import { Link, usePathname } from 'expo-router';
import { useRef, type ComponentRef } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAccount } from '../../data/StoreProvider';
import { Icon, makeStyles, Press, radius, size, SlidingColor, space, Text, type IconName } from '../../ui';
import { useNavigationContext } from './NavigationProvider';
import { INCOME, INVESTMENTS, INVOICES, isAt, OVERVIEW, pressed, SERVER, SETTINGS, SPENDING, TAXES } from './places';

const TABS = [OVERVIEW, INCOME, SPENDING, INVESTMENTS];
/** The places behind More. */
export const useMenu = () => (useAccount().people ? [INVOICES, TAXES, SERVER, SETTINGS] : [INVOICES, TAXES, SETTINGS]);

/** Navigation on phones. Only the current place has its name. The last tab opens a menu, and has the name of a place that is in it. */
export function TabBar() {
  const styles = useStyles();
  const path = usePathname();
  const { bottom } = useSafeAreaInsets();
  const { jump, menuOpen, setMenuOpen, setBarHeight, color } = useNavigationContext();
  const bar = useRef<ComponentRef<typeof View>>(null);
  const inMenu = useMenu().find((place) => isAt(path, place));
  return (
    <View
      ref={bar}
      role="navigation"
      aria-label="Main"
      onLayout={({ nativeEvent }) => setBarHeight(nativeEvent.layout.height)}
      style={[styles.bar, { paddingBottom: Math.max(bottom, space[12]) }]}
    >
      {TABS.map((place) => {
        const at = isAt(path, place);
        const here = at && !menuOpen;
        const go = pressed(place, path, jump);
        return (
          <Link
            key={place.href}
            href={place.href}
            onPress={(event) => {
              setMenuOpen(false);
              go?.(event);
            }}
            asChild
          >
            <Press hover={here ? 'none' : 'shade'} role="link" aria-label={place.name} aria-current={at ? 'page' : undefined} style={here ? styles.here : styles.tab}>
              <SlidingColor place={place.href} here={here} whereabouts={color} inside={bar} style={styles.pill} />
              <Inside icon={place.icon} name={place.name} here={here} />
            </Press>
          </Link>
        );
      })}
      <Press
        hover={menuOpen || inMenu ? 'none' : 'shade'}
        role="button"
        aria-label={inMenu ? `More, now in ${inMenu.name}` : 'More'}
        aria-expanded={menuOpen}
        onPress={() => setMenuOpen(!menuOpen)}
        style={menuOpen || inMenu ? styles.here : styles.tab}
      >
        <SlidingColor place="more" here={menuOpen || inMenu !== undefined} whereabouts={color} inside={bar} style={styles.pill} />
        <Inside icon="more" name={menuOpen || !inMenu ? 'More' : inMenu.name} here={menuOpen || inMenu !== undefined} />
      </Press>
    </View>
  );
}

function Inside({ icon, name, here }: { icon: IconName; name: string; here: boolean }) {
  return (
    <>
      <Icon name={icon} color={here ? 'onInk' : 'inkSoft'} />
      {here && (
        <Text type="bodyStrong" color="onInk" numberOfLines={1}>
          {name}
        </Text>
      )}
    </>
  );
}

const useStyles = makeStyles(({ colors }) => {
  const tab = { minHeight: size.control, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[8], borderRadius: radius.pill } as const;
  return {
    bar: { flexDirection: 'row', paddingTop: space[8], paddingHorizontal: space[8], backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.line },
    // Not `flex: 1`: on phones, a tab that was the current one would keep the width of its name.
    tab: { ...tab, flexGrow: 1, flexShrink: 1, width: 0 },
    // Over the others, because its color slides here from one of them.
    here: { ...tab, paddingHorizontal: space[16], zIndex: 1 },
    pill: { borderRadius: radius.pill, backgroundColor: colors.ink },
  };
});
