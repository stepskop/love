import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';

export interface GlassProps {
  /** Once something is behind it. */
  shown: boolean;
  /** Of what is on it. The glass goes on a little under that, and ends without a line. */
  height: number;
  /** The `BehindGlass` that it blurs. */
  behind: RefObject<ComponentRef<typeof View> | null>;
}

/** How far it goes on under its height. */
export const EDGE = 36;
/** How much of the color of the page is on it, at the top and near the end, as the last two digits of a color. So the title can be read over anything. */
export const TINT = { dark: ['CC', '8F'], light: ['D6', '9E'] } as const;
