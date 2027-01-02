import { Link, usePathname } from 'expo-router';
import type { ComponentRef, RefObject } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, makeStyles, Press, radius, size, SlidingColor, space, Text } from '../../ui';
import { useNavigationContext } from './NavigationProvider';
import { isAt, pressed, TABS } from './places';

/** Navigation on phones. Only the current place has its name. Settings is in the corner above. */
export function TabBar({ inside }: { inside: RefObject<ComponentRef<typeof View> | null> }) {
  const styles = useStyles();
  const path = usePathname();
  const { bottom } = useSafeAreaInsets();
  const { jump, color } = useNavigationContext();
  const places = TABS.map((place) => ({ place, here: isAt(path, place) }));
  return (
    <View role="navigation" aria-label="Main" style={[styles.bar, places.some(({ here }) => here) && styles.onTop, { paddingBottom: Math.max(bottom, space[12]) }]}>
      {places.map(({ place, here }) => (
        <Link key={place.href} href={place.href} onPress={pressed(place, path, jump)} asChild>
          <Press hover={here ? 'none' : 'shade'} role="link" aria-label={place.name} aria-current={here ? 'page' : undefined} style={here ? styles.here : styles.tab}>
            <Inside place={place} here={here} color="inkSoft" />
            <SlidingColor place={place.href} here={here} whereabouts={color} inside={inside} style={styles.pill}>
              <View style={[styles.here, styles.fill]}>
                <Inside place={place} here color="onInk" />
              </View>
            </SlidingColor>
          </Press>
        </Link>
      ))}
    </View>
  );
}

function Inside({ place, here, color }: { place: (typeof TABS)[number]; here: boolean; color: 'inkSoft' | 'onInk' }) {
  return (
    <>
      <Icon name={place.icon} color={color} />
      {here && (
        <Text type="bodyStrong" color={color} numberOfLines={1}>
          {place.name}
        </Text>
      )}
    </>
  );
}

const useStyles = makeStyles(({ colors }) => {
  const tab = { minHeight: size.control, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[8], borderRadius: radius.pill } as const;
  return {
    bar: { flexDirection: 'row', paddingTop: space[8], paddingHorizontal: space[8], backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.line },
    // The color comes from the corner, over the page.
    onTop: { zIndex: 1 },
    // Not `flex: 1`: on phones, a tab that was the current one would keep the width of its name.
    tab: { ...tab, flexGrow: 1, flexShrink: 1, width: 0 },
    // Over the others, because its color slides here from one of them.
    here: { ...tab, paddingHorizontal: space[16], zIndex: 1 },
    fill: { flex: 1 },
    pill: { borderRadius: radius.pill, backgroundColor: colors.ink },
  };
});
