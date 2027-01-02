import { ThemeProvider as RouterTheme, DefaultTheme } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { readAppearance, saveAppearance } from '../data/appearance';
import { StoreProvider } from '../data/StoreProvider';
import { StartPage } from '../features/account/ConnectFlow';
import { SignInPage, SignInWindow } from '../features/account/SignIn';
import { FormsProvider } from '../features/items/FormsProvider';
import { LockProvider } from '../features/lock/LockProvider';
import { NavigationProvider } from '../features/navigation/NavigationProvider';
import { Screens } from '../features/navigation/Screens';
import { NoticeProvider } from '../features/notice/NoticeProvider';
import { OpeningProvider, Unopened, useHold } from '../features/opening/Opening';
import { ThemeProvider, useTheme, WindowButtons } from '../ui';
import { useAppFonts } from '../ui/fonts';

/** A screen that isn't here is never shown. */
const SCREENS = ['index', 'income', 'taxes', 'expenses', 'investments', 'server', 'settings', 'invite/[code]', 'components', '+not-found'];

/** Pages have our own color. Expo Router would put its own behind them. */
const NO_COLOR = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: 'transparent' } };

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
  return (
    <StoreProvider
      waiting={(error, tryAgain) => <Unopened error={error} tryAgain={tryAgain} />}
      ask={(opened, connection) => {
        if (connection.on === 'device') return <StartPage connection={connection} deleted={opened.kind === 'start' ? opened.deleted : undefined} />;
        if (opened.kind !== 'signIn') return null;
        return opened.before ? <SignInWindow email={opened.before.email} connection={connection} /> : <SignInPage signUp={opened.signUp} deleted={opened.deleted} connection={connection} />;
      }}
    >
      <LockProvider>
        <NoticeProvider>
          <FormsProvider>
            <NavigationProvider>
              <RouterTheme value={NO_COLOR}>
                <Screens>
                  {SCREENS.map((name) => (
                    <Screens.Screen key={name} name={name} />
                  ))}
                </Screens>
              </RouterTheme>
            </NavigationProvider>
          </FormsProvider>
        </NoticeProvider>
      </LockProvider>
    </StoreProvider>
  );
}
