import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';

import { readAppearance, saveAppearance } from '../data/appearance';
import { StoreProvider } from '../data/StoreProvider';
import { StartPage } from '../features/account/ConnectFlow';
import { SignInPage, SignInWindow } from '../features/account/SignIn';
import { FormsProvider } from '../features/items/FormsProvider';
import { MoreMenu } from '../features/navigation/MoreMenu';
import { Connect, NavigationProvider } from '../features/navigation/NavigationProvider';
import { TabBar } from '../features/navigation/TabBar';
import { Button, space, Text, ThemeProvider, useTheme, WindowButtons } from '../ui';
import { useAppFonts } from '../ui/fonts';

/** A screen that isn't here is never shown. */
const SCREENS = ['index', 'income', 'taxes', 'expenses', 'investments', 'server', 'settings', 'invite/[code]', 'components', '+not-found'];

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
      <WindowButtons />
      <StoreProvider
        waiting={(error, tryAgain) => <Waiting error={error} tryAgain={tryAgain} />}
        ask={(opened, connection) => {
          if (connection.on === 'device') return <StartPage connection={connection} deleted={opened.kind === 'start' ? opened.deleted : undefined} />;
          if (opened.kind !== 'signIn') return null;
          return opened.before ? <SignInWindow email={opened.before.email} connection={connection} /> : <SignInPage signUp={opened.signUp} deleted={opened.deleted} connection={connection} />;
        }}
      >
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

function Waiting({ error, tryAgain }: { error: string | undefined; tryAgain(): void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: space[16], padding: space[16], backgroundColor: colors.page }}>
      <Text role="status">{error ?? 'Opening your data…'}</Text>
      {error !== undefined && (
        <View>
          <Button label="Try again" onPress={tryAgain} />
        </View>
      )}
    </View>
  );
}
