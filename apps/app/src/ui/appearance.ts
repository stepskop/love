import { accentNames, DEFAULT_ACCENT, type Accent, type Mode } from './colors';

export interface Appearance {
  /** "system" follows the phone or computer. */
  mode: 'system' | Mode;
  accent: Accent;
}

export const DEFAULT_APPEARANCE: Appearance = { mode: 'system', accent: DEFAULT_ACCENT };

/** From what was saved. Another version of the app can have saved something this one doesn't know. */
export function toAppearance(saved: unknown): Appearance {
  const { mode, accent } = (typeof saved === 'object' && saved !== null ? saved : {}) as Record<string, unknown>;
  return {
    mode: mode === 'light' || mode === 'dark' ? mode : DEFAULT_APPEARANCE.mode,
    accent: accentNames.find((name) => name === accent) ?? DEFAULT_APPEARANCE.accent,
  };
}
