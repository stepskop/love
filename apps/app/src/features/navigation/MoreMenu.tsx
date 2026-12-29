import { Link, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { BackHandler, Platform, Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion } from 'react-native-reanimated';

import { Icon, makeStyles, movedByBrowser, Press, radius, space, Text, useSheet } from '../../ui';
import { useNavigationContext } from './NavigationProvider';
import { INVOICES, isAt, pressed, type Place } from './places';
import { useMenu } from './TabBar';

const ON_WEB = Platform.OS === 'web';

/** Over the screen of a phone and above its bar, which stays in reach. Slides up from there. */
export function MoreMenu() {
  const styles = useStyles();
  const path = usePathname();
  const places = useMenu();
  const { jump, numbers, menuOpen, setMenuOpen, barHeight } = useNavigationContext();
  const close = () => setMenuOpen(false);
  useClosing(menuOpen, close);
  const { down, there, pulled, sheetView, veilView, panHandlers, onLayout } = useSheet(menuOpen, close);
  const menu = useAnimatedStyle(() => ({ transform: [{ translateY: `${down.value * 100}%` }] }));
  const calm = useReducedMotion();
  const veil = useAnimatedStyle(() => ({ opacity: 1 - down.value }));
  if (!there) return null;

  const details: Record<string, string> = { Invoices: numbers.invoices, Taxes: numbers.taxes, Server: 'Users and invites', Settings: 'Sync, appearance, connected apps' };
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
            <Text type="small" color={place === INVOICES && numbers.overdue > 0 ? 'loss' : 'inkMuted'}>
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
      <Animated.View ref={veilView} style={[styles.veil, ON_WEB && !calm && movedByBrowser('opacity'), veil]}>
        <Pressable role="button" aria-label="Close menu" onPress={close} style={styles.fill} />
      </Animated.View>
      <Animated.View ref={sheetView} {...panHandlers} onLayout={onLayout} role="menu" aria-label="More" style={[styles.menu, ON_WEB && !calm && movedByBrowser('transform'), menu]}>
        <View style={styles.handle} />
        {places.map((place, i) => row(place, i === places.length - 1))}
      </Animated.View>
    </View>
  );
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
    veil: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.veil },
    fill: { flex: 1 },
    menu: { paddingTop: space[12], paddingBottom: space[8], paddingHorizontal: space[20], borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, backgroundColor: colors.card, ...(ON_WEB && ({ touchAction: 'none', userSelect: 'none' } as object)) },
    handle: { alignSelf: 'center', width: 40, height: 5, marginBottom: space[4], borderRadius: radius.bar, backgroundColor: colors.controlEdge },
    last,
    row: { ...last, borderBottomWidth: 1, borderBottomColor: colors.line },
    words: { flex: 1 },
  };
});
