import { formatMoney } from '@love/core';
import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { makeStyles, radius, Text, useMoved, useTheme } from '../../ui';
import { CURRENCY } from '../items/items';

const HEIGHT = 28;

/** Income on its way to the yearly limit. The bar goes on past the limit, to show by how much income is over. */
export function LimitBar({ income, postponed, limit }: { income: number; postponed: number; limit: number }) {
  const styles = useStyles();
  const whole = Math.max(limit * 1.2, income + postponed, 1);
  const { colors } = useTheme();
  const [used, later, mark] = [useMoved(Math.max(0, income) / whole), useMoved(postponed / whole), useMoved(limit / whole)];
  // It changes its color when it passes the mark, not before.
  const bar = useAnimatedStyle(() => ({ width: `${used.value * 100}%`, backgroundColor: used.value > mark.value ? colors.lossFill : colors.accent }), [colors]);
  const moved = useAnimatedStyle(() => ({ left: `${used.value * 100}%`, width: `${later.value * 100}%` }));
  const at = useAnimatedStyle(() => ({ left: `${mark.value * 100}%` }));
  const upTo = useAnimatedStyle(() => ({ width: `${mark.value * 100}%` }));
  const text = `Limit ${formatMoney({ minor: limit, currency: CURRENCY })}`;
  return (
    <View role="img" aria-label={`${Math.round(limit > 0 ? (income / limit) * 100 : 0)}% of the limit${postponed > 0 ? `, and ${formatMoney({ minor: postponed, currency: CURRENCY })} postponed` : ''}`}>
      <View style={styles.track}>
        <Animated.View style={[styles.income, bar]} />
        {postponed > 0 && <Animated.View style={[styles.postponed, moved]} />}
        <Animated.View style={[styles.limit, at]} />
      </View>
      <Animated.View style={upTo}>
        <Text type="small" color="inkSoft" style={styles.text}>
          {text}
        </Text>
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  track: { height: HEIGHT, borderRadius: radius.bar, backgroundColor: colors.field, overflow: 'hidden' },
  income: { height: HEIGHT },
  postponed: { position: 'absolute', top: 0, bottom: 0, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.chartOnce, borderRadius: radius.bar },
  limit: { position: 'absolute', top: 0, bottom: 0, width: 3, backgroundColor: colors.ink },
  text: { textAlign: 'right', marginTop: 6 },
}));
