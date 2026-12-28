import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';

import { StoreProvider } from '../data/StoreProvider';
import { FormsProvider } from '../features/items/FormsProvider';
import { TabBar, TopNav } from '../features/navigation/Bars';
import { space, Text, ThemeProvider, useTheme } from '../ui';
import { useAppFonts } from '../ui/fonts';

/** A screen that isn't here is never shown. */
const SCREENS = ['index', 'income', 'invoices', 'taxes', 'spending', 'investments', 'more', 'settings', 'components', '+not-found'];

export default function Layout() {
  if (!useAppFonts()) return null;
  return (
    <ThemeProvider>
      <Inside />
    </ThemeProvider>
  );
}

function Inside() {
  const { mode, wide, colors } = useTheme();
  return (
    <>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <StoreProvider waiting={(error) => <Waiting text={error ?? 'Opening your data…'} />}>
        <FormsProvider>
          <Tabs
            tabBar={({ state, navigateToTab }) => {
              const jump = (screen: string) => navigateToTab(state.routes.find(({ name }) => name === screen)!.key);
              return wide ? <TopNav jump={jump} /> : <TabBar jump={jump} />;
            }}
            screenOptions={{ headerShown: false, tabBarPosition: wide ? 'top' : 'bottom', sceneStyle: { backgroundColor: colors.page } }}
          >
            {SCREENS.map((name) => (
              <Tabs.Screen key={name} name={name} />
            ))}
          </Tabs>
        </FormsProvider>
      </StoreProvider>
    </>
  );
}

function Waiting({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: space[16], backgroundColor: colors.page }}>
      <Text role="status">{text}</Text>
    </View>
  );
}
