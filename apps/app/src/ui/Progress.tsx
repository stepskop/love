import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import type { ColorName } from './colors';
import { useMoved } from './motion';
import { makeStyles, useTheme } from './theme';
import { radius } from './tokens';

/** A part of a whole. Always with the number in words beside it. Past 1 it is full and turns `lossFill`. `quiet` is for the parts that matter less, and `loss` for money that goes out. */
export function Progress({ label, value, quiet = false, loss = false }: { label: string; value: number; quiet?: boolean; loss?: boolean }) {
  const styles = useStyles();
  const percent = Math.min(100, Math.max(0, value * 100));
  const shown = useMoved(percent);
  const width = useAnimatedStyle(() => ({ width: `${shown.value}%` }));
  return (
    <View role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} style={styles.track}>
      <Animated.View style={[styles.bar, quiet && styles.quiet, (loss || value > 1) && styles.over, width]} />
    </View>
  );
}

export interface Part {
  name: string;
  share: number;
  color: ColorName;
}

/** How a whole is divided. Needs a list with the same colors under it. */
export function SplitBar({ parts }: { parts: readonly Part[] }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const shown = parts.filter((part) => part.share > 0);
  return (
    <View role="img" aria-label={shown.map((part) => part.name).join(', ')} style={styles.split}>
      {shown.map((part, i) => (
        <View
          key={part.name}
          style={[{ flex: part.share, backgroundColor: colors[part.color] }, i === 0 && styles.first, i === shown.length - 1 && styles.last]}
        />
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  track: { height: 10, borderRadius: radius.bar, backgroundColor: colors.field, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: radius.bar, backgroundColor: colors.accent },
  quiet: { backgroundColor: colors.chartSpending },
  over: { backgroundColor: colors.lossFill },
  split: { flexDirection: 'row', gap: 2, height: 20 },
  first: { borderTopLeftRadius: radius.bar, borderBottomLeftRadius: radius.bar },
  last: { borderTopRightRadius: radius.bar, borderBottomRightRadius: radius.bar },
}));
