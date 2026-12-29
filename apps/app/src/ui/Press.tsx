import { useState, type ComponentProps, type ReactNode } from 'react';
import { Platform, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { FADE_MS } from './between';
import { shades, type ColorName } from './colors';
import { Text, type TextProps } from './Text';
import { useTheme } from './theme';
import { radius, space } from './tokens';

/**
 * How something looks while the mouse is over it:
 * - `shade`: its background gets a little stronger. For buttons and fields.
 * - `accent`: the same, for something filled with the accent.
 * - `edge`: a ring around it. For cards and tiles, which would look like the page if they got darker.
 * - `line`: a color behind it, wider than its text. For a row in a card.
 * - `none`: something inside it changes, such as its text.
 */
export type Hover = 'shade' | 'accent' | 'edge' | 'line' | 'none';

interface PressProps extends Omit<ComponentProps<typeof Pressable>, 'style' | 'children'> {
  hover: Hover;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode | ((hovered: boolean) => ReactNode);
}

/** Everything that can be pressed. A finger doesn't hover, so nothing stays on after a tap. */
export function Press({ hover, style, children, disabled, onHoverIn, onHoverOut, ...props }: PressProps) {
  const { colors } = useTheme();
  const calm = useReducedMotion();
  const [inside, setInside] = useState(false);
  const hovered = inside && !disabled;
  const smooth = Platform.OS === 'web' && ({ transitionProperty: 'box-shadow, background-color, border-radius', transitionDuration: calm ? '0s' : `${FADE_MS}ms` } as ViewStyle);
  // Shadows, because they are under the text and keep the round corners.
  const shadow = {
    shade: `inset 0 0 0 999px ${shades(colors).quiet}`,
    accent: `inset 0 0 0 999px ${shades(colors).accent}`,
    edge: `0 0 0 2px ${colors.buttonQuiet}`,
    line: undefined,
    none: undefined,
  }[hover];
  return (
    <Pressable
      {...props}
      disabled={disabled}
      onHoverIn={(event) => {
        setInside(true);
        onHoverIn?.(event);
      }}
      onHoverOut={(event) => {
        setInside(false);
        onHoverOut?.(event);
      }}
      style={[style, smooth, hovered && shadow !== undefined && { boxShadow: shadow }]}
    >
      {hover === 'line' && <View style={[BEHIND, smooth, hovered && { backgroundColor: colors.field }]} />}
      {typeof children === 'function' ? children(hovered) : children}
    </Pressable>
  );
}

/** Under the text of the row, and still over its card. */
const BEHIND: ViewStyle = { position: 'absolute', top: 0, bottom: 0, left: -space[12], right: -space[12], zIndex: -1, borderRadius: radius.row, pointerEvents: 'none' };

/** Text that is pressed, such as a link. It gets another color under the mouse, or a line where the accent has no second color. */
export function PressText({ hovered, color = 'accentText', style, ...props }: TextProps & { hovered: boolean }) {
  const { colors } = useTheme();
  const other: ColorName | undefined = color === 'loss' ? 'onLossTint' : color === 'accentText' ? 'accentTextHover' : undefined;
  const second = other && colors[other] !== colors[color] ? other : undefined;
  return <Text {...props} color={(hovered && second) || color} style={[style, hovered && !second && { textDecorationLine: 'underline' }]} />;
}
