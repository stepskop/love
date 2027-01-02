import { setBackgroundColorAsync } from 'expo-system-ui';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useColorScheme, useWindowDimensions, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { DEFAULT_APPEARANCE, type Appearance } from './appearance';
import { colorsFor, shades, type Colors, type Mode } from './colors';
import { TITLE_BAR } from './titleBar';
import { radius, size, space } from './tokens';

/** From this width there is room for a list and its form side by side. Narrower screens get the phone layout. */
export const WIDE_FROM = 900;

/**
 * How big everything is in the wide layout and on phones: 1 is the size in the design. Text, controls
 * and spaces change together. For a finger, nothing gets smaller than `size.touch`.
 */
export const SCALE = { wide: 0.8, narrow: 1 };

/** An open list shows about eight options, and part of the next one. */
const LIST_HEIGHT = 380;

const hasMouse = Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches;

export interface Theme {
  mode: Mode;
  colors: Colors;
  /** The desktop layout, with its text sizes and spacing. */
  wide: boolean;
  /** Not wider than a phone. Forms are pulled up here, and are windows on everything wider. */
  phone: boolean;
  /** `makeStyles`, `Text` and `Icon` apply it. Needed only for sizes that are calculated somewhere else. */
  scale: number;
}

interface ThemeContext {
  theme: Theme;
  appearance: Appearance;
  setAppearance(appearance: Appearance): void;
}

const Context = createContext<ThemeContext | undefined>(undefined);

interface ThemeProviderProps {
  /** What was chosen before. */
  initial?: Appearance;
  /** Saves what is chosen now. */
  onChange?(appearance: Appearance): void;
  children: ReactNode;
}

/** Everything in `ui` needs this around it. */
export function ThemeProvider({ initial = DEFAULT_APPEARANCE, onChange, children }: ThemeProviderProps) {
  const [appearance, setAppearance] = useState(initial);
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const mode = appearance.mode === 'system' ? system : appearance.mode;
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_FROM;
  const phone = width <= size.phone;

  const theme = useMemo(() => ({ mode, colors: colorsFor(mode, appearance.accent), wide, phone, scale: wide ? SCALE.wide : SCALE.narrow }), [mode, appearance.accent, wide, phone]);
  useEffect(() => paintOutside(theme), [theme]);

  const value = useMemo(() => {
    const choose = (next: Appearance) => {
      setAppearance(next);
      onChange?.(next);
    };
    return { theme, appearance, setAppearance: choose };
  }, [theme, appearance, onChange]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Everything in it has the size of the design, also where the rest is smaller. For a screen with almost nothing on it. */
export function FullSize({ children }: { children: ReactNode }) {
  const value = useThemeContext();
  const full = useMemo(() => ({ ...value, theme: { ...value.theme, scale: 1 } }), [value]);
  return <Context.Provider value={full}>{children}</Context.Provider>;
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

const SIZES = /^(width|height|(min|max)(Width|Height)|flexBasis|top|bottom|left|right|gap|rowGap|columnGap|(margin|padding)\w*|border\w*Radius|fontSize|lineHeight|letterSpacing)$/;
const TAPPED = /^(width|height|minWidth|minHeight)$/;

/** Lines of 1px and borders stay as they are, because thinner ones are hard to see. */
function scaled<T extends Styles<T>>(styles: T, scale: number): T {
  const change = (key: string, value: unknown) => {
    if (typeof value !== 'number' || !SIZES.test(key) || (key !== 'letterSpacing' && Math.abs(value) <= 1)) return value;
    const smaller = Math.round(value * scale * 100) / 100;
    return !hasMouse && TAPPED.test(key) && value >= size.touch ? Math.max(size.touch, smaller) : smaller;
  };
  const each = (style: object) => Object.fromEntries(Object.entries(style).map(([key, value]) => [key, change(key, value)]));
  return Object.fromEntries(Object.entries(styles).map(([name, style]) => [name, each(style as object)])) as T;
}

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
      styles = StyleSheet.create(scaled(create(theme), theme.scale) as never) as T;
      made.set(theme, styles);
    }
    return styles;
  };
}

/**
 * The open list of a dropdown. Browsers open their usual list as a separate window, which is white until its
 * colors fade in, so it flashes in dark mode. In Chrome and Edge `base-select` draws it in the page instead.
 * The others get `SelectList`, and phones keep their own. React styles can't reach the parts of a list.
 */
function dropdowns({ colors, scale }: Pick<Theme, 'colors' | 'scale'>) {
  const px = (value: number) => `${value * scale}px`;
  const list = `box-sizing:border-box;padding:${px(space[4])};max-height:${px(LIST_HEIGHT)};border:1px solid ${colors.buttonQuiet};border-radius:${px(radius.field)};background:${colors.field};color:${colors.ink};box-shadow:0 8px 24px rgb(0 0 0/.25);overscroll-behavior:contain`;
  const option = `box-sizing:border-box;min-height:${px(size.touch)};padding:0 ${px(space[8])};border-radius:${px(radius.chip)};outline:0`;
  const shade = `background:${shades(colors).quiet}`;
  const ring = `outline:2px solid ${colors.accent};outline-offset:-2px`;
  return `
select{appearance:none}
.love-list{${list};position:fixed;inset:auto;margin:0;overflow:auto;outline:0;cursor:default;user-select:none}
.love-list>*{${option};display:flex;align-items:center;gap:${px(space[8])}}
.love-list>*::before{content:'✓';visibility:hidden}
.love-list>[aria-selected=true]::before{visibility:visible}
.love-list>[data-active]{${shade}}
.love-list>[data-active=keyboard]{${ring}}
@supports (appearance:base-select){@media (hover:hover) and (pointer:fine){
select,::picker(select){appearance:base-select}
select{align-items:center}
select::picker-icon{display:none}
::picker(select){${list};margin:${px(space[4])} 0}
option{${option}}
option:hover,option:focus-visible{${shade}}
option:focus-visible{${ring}}
}}`;
}

/**
 * A thin grey bar without a track or arrows, everywhere in the app. Firefox can't be told more than the
 * colors, and Chrome ignores the rest once it gets those, so they are only for Firefox. Phones have their own.
 */
function scrollBars({ colors }: Pick<Theme, 'colors'>) {
  const bars = (of: string) => `
${of}::-webkit-scrollbar{width:12px;height:12px}
${of}::-webkit-scrollbar-track,${of}::-webkit-scrollbar-corner{background:transparent}
${of}::-webkit-scrollbar-track{margin:${space[4]}px}
${of}::-webkit-scrollbar-button{display:none}
${of}::-webkit-scrollbar-thumb{min-height:${size.touch}px;border:3px solid transparent;border-radius:${radius.pill}px;background:${colors.controlEdge} content-box}
${of}::-webkit-scrollbar-thumb:hover,${of}::-webkit-scrollbar-thumb:active{background-color:${colors.inkMuted}}`;
  // The page scrolls under the navigation, which is in the title bar there. Its bar starts below the buttons of the window.
  const below = TITLE_BAR > 0 ? `[data-testid=under-nav]::-webkit-scrollbar-track{margin-top:${TITLE_BAR + space[4]}px}` : '';
  return `
@media (pointer:fine){${bars('')}${below}
@supports (appearance:base-select){${bars('::picker(select)')}
}
@supports not selector(::-webkit-scrollbar){*{scrollbar-width:thin;scrollbar-color:${colors.controlEdge} transparent}}
}`;
}

let barWidth: number | undefined;
/** How much room the bar of a scrolled page takes beside it. Nothing on phones, which draw it over the page. */
export function scrollBarWidth(): number {
  if (Platform.OS !== 'web') return 0;
  if (barWidth === undefined) {
    const box = document.body.appendChild(document.createElement('div'));
    box.style.cssText = 'position:absolute;width:100px;height:0;overflow-y:scroll;visibility:hidden';
    barWidth = box.offsetWidth - box.clientWidth;
    box.remove();
  }
  return barWidth;
}

/** Colors what React doesn't draw: the space behind the app, scroll bars, and the browser's own controls. */
function paintOutside({ mode, colors, scale }: Theme) {
  if (Platform.OS !== 'web') {
    setBackgroundColorAsync(colors.page).catch((error) => console.warn('The background color could not be set', error));
    return;
  }
  document.documentElement.style.colorScheme = mode;
  document.body.style.backgroundColor = colors.page;
  window.loveDesktop?.paint?.(colors.page);
  // Safari on the iPad and on a wide iPhone zooms in on a field with text under 16px, and stays there. This stops that, and people can still zoom.
  // On Android it would stop them, so it isn't in index.html.
  if (/iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    document.querySelector('meta[name=viewport]')?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, shrink-to-fit=no');
  }
  let sheet = document.getElementById('love-focus');
  if (!sheet) {
    sheet = document.head.appendChild(document.createElement('style'));
    sheet.id = 'love-focus';
  }
  // React Native styles can't tell a keyboard focus from a click. Fields show their own.
  sheet.textContent = `:focus-visible:not(input,textarea,select,option){outline:3px solid ${colors.ink};outline-offset:2px}[data-testid=notice] :focus-visible{outline-color:${colors.onInk};outline-offset:-2px}${scrollBars({ colors })}${dropdowns({ colors, scale })}`;
}
