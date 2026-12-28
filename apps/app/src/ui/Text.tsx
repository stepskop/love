import { Text as NativeText, type TextProps as NativeTextProps, type TextStyle } from 'react-native';

import type { ColorName } from './colors';
import { fontFamily } from './fonts';
import { useTheme, type Theme } from './theme';
import { textTokens } from './tokens';

type Token = keyof typeof textTokens;
/** `body` is 16px on the phone and 15px on a wide screen, before the scale. */
export type TextType = Exclude<Token, 'bodyDesktop' | 'bodyDesktopStrong'>;

/** The size for this screen. Big text is one step smaller on the phone. */
function tokenFor(type: TextType, { wide }: Theme): Token {
  if (type === 'body') return wide ? 'bodyDesktop' : 'body';
  if (type === 'bodyStrong') return wide ? 'bodyDesktopStrong' : 'bodyStrong';
  if (type === 'title') return wide ? 'title' : 'amount';
  if (type === 'amountHero') return wide ? 'amountHero' : 'amountLarge';
  return type;
}

export function textStyle(type: TextType, theme: Theme): TextStyle {
  const { family, weight, fontSize, lineHeight, letterSpacing } = textTokens[tokenFor(type, theme)];
  return {
    fontFamily: fontFamily[family === 'mono' ? 'mono' : weight],
    fontSize: fontSize * theme.scale,
    lineHeight: lineHeight * theme.scale,
    letterSpacing: letterSpacing * theme.scale,
    fontVariant: ['tabular-nums'], // So that amounts line up in columns.
  };
}

export interface TextProps extends NativeTextProps {
  type?: TextType;
  color?: ColorName;
  /** Makes `small` and `caption` stand out. Other sizes have a strong type of their own. */
  strong?: boolean;
}

const HEADINGS: Partial<Record<TextType, number>> = { title: 1, heading: 2, subheading: 3 };

/** All text in the app. A title or heading is one for screen readers too, unless its role is "none". */
export function Text({ type = 'body', color = 'ink', strong = false, style, ...props }: TextProps) {
  const theme = useTheme();
  const level = HEADINGS[type];
  return (
    <NativeText
      {...(level !== undefined && props.role !== 'none' && { role: 'heading' as const, 'aria-level': level })}
      {...props}
      style={[textStyle(type, theme), { color: theme.colors[color] }, strong && { fontFamily: fontFamily[600] }, style]}
    />
  );
}
