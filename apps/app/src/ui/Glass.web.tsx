import type { CSSProperties, ReactNode, Ref } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { EDGE, TINT, type GlassProps } from './Glass.shared';
import { scrollBarWidth, useTheme } from './theme';

/** From the top down to `from` before the end it is whole, and at `to` before the end it is gone. */
const fades = (from: number, to: number): CSSProperties => {
  const maskImage = `linear-gradient(#000 calc(100% - ${from}px), transparent calc(100% - ${to}px))`;
  return { maskImage, WebkitMaskImage: maskImage };
};
const blurs = (backdropFilter: string): CSSProperties => ({ backdropFilter, WebkitBackdropFilter: backdropFilter });

/** What the page looks like behind a title over it: blurred, and less and less towards the end. */
export function Glass({ shown, height }: GlassProps) {
  const { colors, mode } = useTheme();
  const calm = useReducedMotion();
  const [most, less] = TINT[mode];
  // Each layer fades by itself. In one that is half seen around them, browsers don't blur. One that isn't shown is
  // hidden too, so the browser doesn't blur for nothing while pages slide.
  const layer = (style: CSSProperties) => (
    <div style={{ position: 'absolute', inset: 0, opacity: shown ? 1 : 0, visibility: shown ? 'visible' : 'hidden', transition: calm ? undefined : 'opacity 180ms, visibility 180ms', ...style }} />
  );
  return (
    <View aria-hidden testID="glass" style={[styles.glass, { height: height + EDGE, right: scrollBarWidth() }]}>
      {layer({ ...blurs('blur(3px)'), ...fades(31, 0) })}
      {layer({ ...blurs('blur(18px) saturate(1.6)'), ...fades(54, 15) })}
      {layer({ backgroundImage: `linear-gradient(${colors.page}${most} calc(100% - 73px), ${colors.page}${less} calc(100% - 40px), ${colors.page}00)` })}
    </View>
  );
}

/** Around what `Glass` blurs. Only Android needs it. */
export function BehindGlass({ style, children }: { ref?: Ref<never>; style?: ViewStyle; children: ReactNode }) {
  return <View style={style}>{children}</View>;
}

const styles = StyleSheet.create({
  glass: { position: 'absolute', top: 0, left: 0, pointerEvents: 'none' },
});
