import { formatMoney } from '@love/core';
import { View } from 'react-native';

import { makeStyles, radius, Text } from '../../ui';
import { CURRENCY } from '../items/items';

const HEIGHT = 28;

/** Income on its way to the yearly limit. The bar goes on past the limit, to show by how much income is over. */
export function LimitBar({ income, postponed, limit }: { income: number; postponed: number; limit: number }) {
  const styles = useStyles();
  const whole = Math.max(limit * 1.2, income + postponed, 1);
  const at = `${(limit / whole) * 100}%` as const;
  const text = `Limit ${formatMoney({ minor: limit, currency: CURRENCY })}`;
  return (
    <View role="img" aria-label={`${Math.round(limit > 0 ? (income / limit) * 100 : 0)}% of the limit${postponed > 0 ? `, and ${formatMoney({ minor: postponed, currency: CURRENCY })} postponed` : ''}`}>
      <View style={styles.track}>
        <View style={[styles.income, income > limit && styles.over, { width: `${Math.max(0, income / whole) * 100}%` }]} />
        {postponed > 0 && <View style={[styles.postponed, { left: `${(Math.max(0, income) / whole) * 100}%`, width: `${(postponed / whole) * 100}%` }]} />}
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
  postponed: { position: 'absolute', top: 0, bottom: 0, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.chartOnce, borderRadius: radius.bar },
  limit: { position: 'absolute', top: 0, bottom: 0, width: 3, backgroundColor: colors.ink },
  text: { textAlign: 'right', marginTop: 6 },
}));
