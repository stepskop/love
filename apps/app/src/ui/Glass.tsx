import { BlurTargetView, BlurView } from 'expo-blur';
import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { EDGE, TINT, type GlassProps } from './Glass.shared';
import { useMoved } from './motion';
import { useTheme } from './theme';

const AnimatedBlur = Animated.createAnimatedComponent(BlurView);
/** Older versions of Android blur too slowly for a page that scrolls. They only get the color. */
const CAN_BLUR = Platform.OS !== 'android' || Number(Platform.Version) >= 31;
const INTENSITY = 40;
/** From here to its end, the blur gets weaker in steps. Phones can't fade it. */
const FADES = 54;
const STEPS = [0.8, 0.6, 0.42, 0.27, 0.15, 0.06];
const STEP = FADES / STEPS.length;

/** What the page looks like behind a title over it: blurred, and less and less towards the end. */
export function Glass({ shown, height, behind }: GlassProps) {
  const { colors, mode } = useTheme();
  const seen = useMoved(shown ? 1 : 0);
  // A page that was never scrolled doesn't need it.
  const [needed, setNeeded] = useState(shown);
  if (shown && !needed) setNeeded(true);
  const color = useAnimatedStyle(() => ({ opacity: seen.value }));
  if (!needed) return null;
  const all = height + EDGE;
  const [most, less] = TINT[mode].map((digits) => parseInt(digits, 16) / 255);
  const part = { seen, behind, tint: mode };
  return (
    <View aria-hidden style={[styles.glass, { height: all }]}>
      {CAN_BLUR && (
        <>
          <Blur {...part} strength={1} top={0} height={all - FADES} />
          {STEPS.map((strength, i) => (
            <Blur key={strength} {...part} strength={strength} top={all - FADES + i * STEP} height={STEP} />
          ))}
        </>
      )}
      <Animated.View style={[StyleSheet.absoluteFill, color]}>
        <Svg width="100%" height={all}>
          <Defs>
            <LinearGradient id="page" x1="0" y1="0" x2="0" y2="1">
              <Stop offset={1 - 73 / all} stopColor={colors.page} stopOpacity={most} />
              <Stop offset={1 - 40 / all} stopColor={colors.page} stopOpacity={less} />
              <Stop offset={1} stopColor={colors.page} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#page)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** Its strength changes, and not its opacity: iOS doesn't blur what is only half there. On Android, its own gray stays as strong as it was at first, so that is none. */
function Blur({ seen, behind, tint, strength, top, height }: Pick<GlassProps, 'behind' | 'height'> & { seen: SharedValue<number>; tint: 'dark' | 'light'; strength: number; top: number }) {
  const intensity = useAnimatedProps(() => ({ intensity: seen.value * strength * INTENSITY }));
  return <AnimatedBlur intensity={0} animatedProps={intensity} tint={tint} blurTarget={behind} blurMethod="dimezisBlurViewSdk31Plus" style={[styles.blur, { top, height }]} />;
}

/** Around what `Glass` blurs. Only Android needs it. */
export function BehindGlass({ ref, style, children }: { ref?: Ref<ComponentRef<typeof View>>; style?: ViewStyle; children: ReactNode }) {
  return (
    <BlurTargetView ref={ref} style={style}>
      {children}
    </BlurTargetView>
  );
}

const styles = StyleSheet.create({
  glass: { position: 'absolute', top: 0, left: 0, right: 0, pointerEvents: 'none' },
  blur: { position: 'absolute', left: 0, right: 0 },
});
