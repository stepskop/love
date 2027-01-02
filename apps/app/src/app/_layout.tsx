import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { readAppearance, saveAppearance } from '../data/appearance';
import { StoreProvider } from '../data/StoreProvider';
import { StartPage } from '../features/account/ConnectFlow';
import { SignInPage, SignInWindow } from '../features/account/SignIn';
import { FormsProvider } from '../features/items/FormsProvider';
import { MoreMenu } from '../features/navigation/MoreMenu';
import { Connect, NavigationProvider } from '../features/navigation/NavigationProvider';
import { TabBar } from '../features/navigation/TabBar';
import { OpeningProvider, Unopened, useHold } from '../features/opening/Opening';
import { ThemeProvider, useTheme, WindowButtons } from '../ui';
import { useAppFonts } from '../ui/fonts';

/** A screen that isn't here is never shown. */
const SCREENS = ['index', 'income', 'taxes', 'expenses', 'investments', 'server', 'settings', 'invite/[code]', 'components', '+not-found'];

const appearance = readAppearance();

export default function Layout() {
  return (
    <ThemeProvider initial={appearance} onChange={saveAppearance}>
      <OpeningProvider>
        <Inside />
      </OpeningProvider>
    </ThemeProvider>
  );
}

function Inside() {
  const { mode } = useTheme();
  const fonts = useAppFonts();
  useHold(!fonts);
  return (
    <>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <WindowButtons />
      {fonts && <App />}
    </>
  );
}

function App() {
  const { wide, colors } = useTheme();
  return (
    <StoreProvider
      waiting={(error, tryAgain) => <Unopened error={error} tryAgain={tryAgain} />}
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
  );
}
