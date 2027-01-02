import { createStandardRouterNavigator, unstable_useReconcileTabHistory, usePathname, type NavigatorContentProps } from 'expo-router';
import { TabRouter, type ParamListBase, type TabNavigationState } from 'expo-router/react-navigation';
import { useEffect, useRef, type ComponentRef } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { Screen, ScreenContainer } from 'react-native-screens';

import { makeStyles, useTheme } from '../../ui';
import { useOpening } from '../opening/Opening';
import { useNavigationContext } from './NavigationProvider';
import { hrefOf, screenOf, TABS } from './places';
import { SettingsCorner } from './SettingsCorner';
import { SlidingPage, useSliding } from './sliding';
import { TabBar } from './TabBar';

const ON_WEB = Platform.OS === 'web';
/** What `react-native-screens` calls a screen that is away, one that can only be seen, and the one that is used. */
const [AWAY, SEEN, HERE] = [0, 1, 2] as const;

type Props = NavigatorContentProps<object, Record<string, never>, object, { preload(name: string): void }>;

/** One screen for each place, kept as it was left. On phones it also slides between them, which the tabs of Expo Router can't do under a finger. */
function Places({ state, descriptors, actions, preload }: Props) {
  unstable_useReconcileTabHistory();
  const styles = useStyles();
  const { wide } = useTheme();
  const { connect, jump } = useNavigationContext();
  const { done } = useOpening();
  const here = state.routes[state.index]!;
  const go = (name: string) => actions.navigate(name, state.routes.find((route) => route.name === name)?.params);
  useEffect(() => connect(go));
  useEffect(() => void setTimeout(() => go('settings'), 8000), []);
  useEffect(() => void setTimeout(() => go('taxes'), 40000), []);

  const path = usePathname();
  // Not from a page that opened from a place.
  const at = TABS.findIndex(({ href }) => href === hrefOf(here.name) && href === path);
  const beside = [TABS[at - 1], TABS[at + 1]].map((place) => (at >= 0 && place ? screenOf(place) : undefined)) as [string | undefined, string | undefined];
  const { sliding, seen, fingers } = useSliding({ here: here.name, beside, go: jump });
  // A finger can only pull in what is already there, and after a tap it slides sooner.
  useEffect(() => {
    if (wide || !done) return;
    const timer = setTimeout(() => beside.forEach((name) => name && !state.routes.some((route) => route.name === name) && preload(name)), IDLE_MS);
    return () => clearTimeout(timer);
  }, [wide, done, here.name]);

  // The color of the current place moves between the bar and the corner.
  const all = useRef<ComponentRef<typeof View>>(null);
  const Frame = ON_WEB ? View : ScreenContainer;
  return (
    <View ref={all} style={styles.fill}>
      <View style={styles.screens} {...fingers}>
        <Frame style={styles.fill}>
          {state.routes.map(({ key, name }) => {
            const focused = name === here.name;
            const shown = focused || seen.includes(name);
            const page = <SlidingPage.Provider value={{ name, sliding, here: focused }}>{descriptors[key]!.render()}</SlidingPage.Provider>;
            const style: ViewStyle = { ...StyleSheet.absoluteFill, zIndex: focused ? 0 : -1 };
            return ON_WEB ? (
              // `inert` is for the browser. React Native doesn't know it.
              <View key={key} {...({ inert: !focused } as object)} style={[style, !shown && styles.away]}>
                {page}
              </View>
            ) : (
              <Screen key={key} activityState={focused ? HERE : shown ? SEEN : AWAY} aria-hidden={!focused} style={style}>
                {page}
              </Screen>
            );
          })}
        </Frame>
      </View>
      {/* On a wide screen, the navigation is on top of each page. */}
      {!wide && (
        <>
          <SettingsCorner inside={all} />
          <TabBar inside={all} />
        </>
      )}
    </View>
  );
}

/** After a page opened, before the ones beside it are drawn. */
const IDLE_MS = 300;

export const Screens = createStandardRouterNavigator<object, TabNavigationState<ParamListBase>, Record<string, never>, object, object, { preload(name: string): void }>(Places, TabRouter, {
  createProps: ({ dispatch }) => ({ preload: (name) => dispatch({ type: 'PRELOAD', payload: { name } }) }),
});

const useStyles = makeStyles(({ colors }) => ({
  fill: { flex: 1 },
  // The pages have no color of their own, because two of them are over each other while they slide.
  screens: { flex: 1, overflow: 'hidden', backgroundColor: colors.page },
  // Not `display`, because Safari would bring back how far the page was scrolled, after it was opened at its top.
  away: { visibility: 'hidden' } as ViewStyle,
}));
