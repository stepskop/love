import { Link, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { BackHandler, Platform, Pressable, View } from 'react-native';

import { Icon, makeStyles, radius, space, Text } from '../../ui';
import { useNavigationContext } from './NavigationProvider';
import { isAt, pressed, type Place } from './places';
import { IN_MENU } from './TabBar';

/** Over the screen of a phone and above its bar, which stays in reach. */
export function MoreMenu() {
  const styles = useStyles();
  const path = usePathname();
  const { jump, numbers, menuOpen, setMenuOpen, barHeight } = useNavigationContext();
  const close = () => setMenuOpen(false);
  useClosing(menuOpen, close);
  if (!menuOpen) return null;

  const details: Record<string, string> = { Invoices: 'What is waiting and what is late', Taxes: numbers.taxes, Settings: 'Sync' };
  const row = (place: Place, last: boolean) => {
    const go = pressed(place, path, jump);
    return (
      <Link
        key={place.href}
        href={place.href}
        onPress={(event) => {
          close();
          go?.(event);
        }}
        asChild
      >
        <Pressable role="link" aria-current={isAt(path, place) ? 'page' : undefined} style={last ? styles.last : styles.row}>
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
        </Pressable>
      </Link>
    );
  };
  return (
    <View style={[styles.over, { bottom: barHeight }]}>
      <Pressable role="button" aria-label="Close menu" onPress={close} style={styles.scrim} />
      <View role="menu" aria-label="More" style={styles.menu}>
        <View style={styles.handle} />
        {IN_MENU.map((place, i) => row(place, i === IN_MENU.length - 1))}
      </View>
    </View>
  );
}

/** Escape, and the back button of Android. */
function useClosing(open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    if (Platform.OS === 'web') {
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
    over: { position: 'absolute', top: 0, left: 0, right: 0, justifyContent: 'flex-end' },
    scrim: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.scrim, opacity: 0.55 },
    menu: { paddingTop: space[12], paddingBottom: space[8], paddingHorizontal: space[20], borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, backgroundColor: colors.card },
    handle: { alignSelf: 'center', width: 40, height: 5, marginBottom: space[4], borderRadius: radius.bar, backgroundColor: colors.controlEdge },
    last,
    row: { ...last, borderBottomWidth: 1, borderBottomColor: colors.line },
    words: { flex: 1 },
  };
});
