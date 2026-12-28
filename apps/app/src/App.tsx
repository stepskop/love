import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';

import { IncomeTest } from './features/income/IncomeTest';
import { ThemeProvider, useTheme } from './ui';
import { Components } from './ui/Components';
import { useAppFonts } from './ui/fonts';

/** Shows every component, to look at and to test: /#components, or on a phone EXPO_PUBLIC_COMPONENTS=1 npm run dev. */
const showComponents = Platform.OS === 'web' ? location.hash === '#components' : process.env.EXPO_PUBLIC_COMPONENTS === '1';

export function App() {
  if (!useAppFonts()) return null;
  return (
    <ThemeProvider>
      <PhoneStatusBar />
      {showComponents ? <Components /> : <IncomeTest />}
    </ThemeProvider>
  );
}

function PhoneStatusBar() {
  return <StatusBar style={useTheme().mode === 'dark' ? 'light' : 'dark'} />;
}
