import { setBackgroundColorAsync } from 'expo-system-ui';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useColorScheme, useWindowDimensions, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { colorsFor, DEFAULT_ACCENT, type Accent, type Colors, type Mode } from './colors';

/** From this width there is room for a list and its form side by side. Narrower screens get the phone layout. */
export const WIDE_FROM = 900;

export interface Theme {
  mode: Mode;
  colors: Colors;
  /** The desktop layout, with its text sizes and spacing. */
  wide: boolean;
}

export interface Appearance {
  /** "system" follows the phone or computer. */
  mode: 'system' | Mode;
  accent: Accent;
}

interface ThemeContext {
  theme: Theme;
  appearance: Appearance;
  setAppearance(appearance: Appearance): void;
}

const Context = createContext<ThemeContext | undefined>(undefined);

/** Everything in `ui` needs this around it. The appearance isn't saved yet: that comes with Settings. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [appearance, setAppearance] = useState<Appearance>({ mode: 'system', accent: DEFAULT_ACCENT });
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const mode = appearance.mode === 'system' ? system : appearance.mode;
  const wide = useWindowDimensions().width >= WIDE_FROM;

  const theme = useMemo(() => ({ mode, colors: colorsFor(mode, appearance.accent), wide }), [mode, appearance.accent, wide]);
  useEffect(() => paintOutside(theme), [theme]);

  const value = useMemo(() => ({ theme, appearance, setAppearance }), [theme, appearance]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

function useThemeContext(): ThemeContext {
  const value = useContext(Context);
  if (!value) throw new Error('Put a ThemeProvider around the app');
  return value;
}

export const useTheme = () => useThemeContext().theme;

export function useAppearance() {
  const { appearance, setAppearance } = useThemeContext();
  return { appearance, setAppearance };
}

type Styles<T> = { [K in keyof T]: ViewStyle | TextStyle | ImageStyle };

/**
 * Styles that depend on the theme. Call it once in a file, and use the hook it returns in the
 * components. The styles are made once for each theme, not once for each component.
 */
export function makeStyles<T extends Styles<T>>(create: (theme: Theme) => T): () => T {
  const made = new WeakMap<Theme, T>();
  return () => {
    const theme = useTheme();
    let styles = made.get(theme);
    if (!styles) {
      styles = StyleSheet.create(create(theme) as never) as T;
      made.set(theme, styles);
    }
    return styles;
  };
}

/** Colors what React doesn't draw: the space behind the app, scrollbars, and the browser's own controls. */
function paintOutside({ mode, colors }: Theme) {
  if (Platform.OS !== 'web') {
    setBackgroundColorAsync(colors.page).catch((error) => console.warn('The background color could not be set', error));
    return;
  }
  document.documentElement.style.colorScheme = mode;
  document.body.style.backgroundColor = colors.page;
  let sheet = document.getElementById('love-focus');
  if (!sheet) {
    sheet = document.head.appendChild(document.createElement('style'));
    sheet.id = 'love-focus';
  }
  // React Native styles can't tell a keyboard focus from a click. Fields show their own.
  sheet.textContent = `:focus-visible:not(input,textarea,select){outline:3px solid ${colors.ink};outline-offset:2px}`;
}
