import Svg, { Path } from 'react-native-svg';

import type { ColorName } from './colors';
import { useTheme } from './theme';
import { icons } from './tokens';

export type IconName = keyof typeof icons;

/** Always next to a word, except for the arrows. So it is hidden from screen readers. */
export function Icon({ name, color = 'ink' }: { name: IconName; color?: ColorName }) {
  const { width, height, lineWidth, path } = icons[name];
  const { colors, scale } = useTheme();
  return (
    <Svg width={width * scale} height={height * scale} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <Path d={path} fill="none" stroke={colors[color]} strokeWidth={lineWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
