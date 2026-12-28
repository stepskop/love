import { accentTokens, colorTokens } from './tokens';

export type Mode = keyof typeof colorTokens;
export type Accent = keyof typeof accentTokens;
export type ColorName = keyof (typeof colorTokens)['light'];
export type Colors = Record<ColorName, string>;

/** The blue of the app icon. */
export const DEFAULT_ACCENT: Accent = 'blue';

/** In the order the color picker shows them. */
export const accentNames = [DEFAULT_ACCENT, ...(Object.keys(accentTokens) as Accent[]).filter((name) => name !== DEFAULT_ACCENT)];

/** Every color for one mode and accent, such as dark with blue. */
export function colorsFor(mode: Mode, accent: Accent): Colors {
  const colors: Colors = { ...colorTokens[mode], ...accentTokens[accent][mode] };
  // The design has a hover color for green links only.
  if (accent !== 'green') colors.accentTextHover = colors.accentText;
  for (const name of Object.keys(colors) as ColorName[]) {
    const reference = /^\{(\w+)\}$/.exec(colors[name])?.[1];
    if (reference) colors[name] = colors[reference as ColorName];
  }
  return colors;
}
