import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';

import { readAppearance, saveAppearance } from '../data/appearance';
import { StoreProvider } from '../data/StoreProvider';
import { FormsProvider } from '../features/items/FormsProvider';
import { MoreMenu } from '../features/navigation/MoreMenu';
import { Connect, NavigationProvider } from '../features/navigation/NavigationProvider';
import { TabBar } from '../features/navigation/TabBar';
import { space, Text, ThemeProvider, useTheme } from '../ui';
import { useAppFonts } from '../ui/fonts';

/** A screen that isn't here is never shown. */
const SCREENS = ['index', 'income', 'invoices', 'taxes', 'spending', 'investments', 'settings', 'components', '+not-found'];

const appearance = readAppearance();

export default function Layout() {
  if (!useAppFonts()) return null;
  return (
    <ThemeProvider initial={appearance} onChange={saveAppearance}>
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
          <NavigationProvider>
            <Tabs
              tabBar={({ state, navigateToTab }) => (
                <>
                  <Connect jump={(screen) => navigateToTab(state.routes.find(({ name }) => name === screen)!.key)} />
                  {/* On a wide screen it is on top of each page. */}
                  {!wide && <TabBar />}
                </>
              )}
              screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.page } }}
            >
              {SCREENS.map((name) => (
                <Tabs.Screen key={name} name={name} />
              ))}
            </Tabs>
            {!wide && <MoreMenu />}
          </NavigationProvider>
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
