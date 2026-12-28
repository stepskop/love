import { formatMoney } from '@love/core';
import { View } from 'react-native';

import { makeStyles, radius, Text } from '../../ui';
import { CURRENCY } from '../items/items';

const HEIGHT = 28;

/** Income on its way to the yearly limit. The bar goes on past the limit, to show by how much income is over. */
export function LimitBar({ income, limit }: { income: number; limit: number }) {
  const styles = useStyles();
  const whole = Math.max(limit * 1.2, income, 1);
  const at = `${(limit / whole) * 100}%` as const;
  const text = `Limit ${formatMoney({ minor: limit, currency: CURRENCY })}`;
  return (
    <View role="img" aria-label={`${Math.round(limit > 0 ? (income / limit) * 100 : 0)}% of the limit`}>
      <View style={styles.track}>
        <View style={[styles.income, income > limit && styles.over, { width: `${Math.max(0, income / whole) * 100}%` }]} />
        <View style={[styles.limit, { left: at }]} />
      </View>
      <View style={{ width: at }}>
        <Text type="small" color="inkSoft" style={styles.text}>
          {text}
        </Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  track: { height: HEIGHT, borderRadius: radius.bar, backgroundColor: colors.field, overflow: 'hidden' },
  income: { height: HEIGHT, backgroundColor: colors.accent },
  over: { backgroundColor: colors.lossFill },
  limit: { position: 'absolute', top: 0, bottom: 0, width: 3, backgroundColor: colors.ink },
  text: { textAlign: 'right', marginTop: 6 },
}));
