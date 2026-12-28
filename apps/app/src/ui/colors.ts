import { accentTokens, colorTokens } from './tokens';

export type Mode = keyof typeof colorTokens;
export type Accent = keyof typeof accentTokens;
export type ColorName = keyof (typeof colorTokens)['light'];
export type Colors = Record<ColorName, string>;

/** The blue of the app icon. */
export const DEFAULT_ACCENT: Accent = 'blue';

/** In the order the color picker shows them. */
export const accentNames = Object.keys(accentTokens) as Accent[];

/** Contrast as in WCAG 2. */
export function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
      const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [high = 0, low = 0] = [light(a), light(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** Over a background while the mouse is on it. `quiet` is for grey ones, `accent` for the accent. */
export function shades({ ink, accent, onAccent }: Colors) {
  // Ink can't be seen on an accent that is almost as light or as dark, so that gets some of its text color.
  return { quiet: `${ink}14`, accent: contrast(accent, ink) < 2 ? `${onAccent}29` : `${ink}29` };
}

/** Every color for one mode and accent, such as dark with blue. */
export function colorsFor(mode: Mode, accent: Accent): Colors {
  const colors: Colors = { ...colorTokens[mode], ...accentTokens[accent][mode] };
  // The design has a hover color for blue links only.
  if (accent !== DEFAULT_ACCENT) colors.accentTextHover = colors.accentText;
  for (const name of Object.keys(colors) as ColorName[]) {
    const reference = /^\{(\w+)\}$/.exec(colors[name])?.[1];
    if (reference) colors[name] = colors[reference as ColorName];
  }
  return colors;
}
