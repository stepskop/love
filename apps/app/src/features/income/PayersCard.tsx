import { formatMoney } from '@love/core';
import { View } from 'react-native';

import { Card, makeStyles, Progress, space, Text } from '../../ui';
import { CURRENCY } from '../items/items';
import type { IncomePageState } from './useIncomePage';

/** Of the whole year, so it stays the same when another month is picked. */
export function PayersCard({ payers, picked, shown: { toBank, invoiced, invoiceOnly, otherYear } }: Pick<IncomePageState, 'payers' | 'picked' | 'shown'>) {
  const styles = useStyles();
  // Every line is always there, also with 0, so that nothing under them moves in another year.
  const sums: [string, number][] = [['In the bank', toBank], ['Invoiced', invoiced], ['On the invoice only', 0 - invoiceOnly], ['Paid in a different year', otherYear]];
  return (
    <Card title={`Who pays you in ${picked.slice(0, 4)}`}>
      {payers.map(({ id, name, share }) => (
        <View key={id} style={styles.payer}>
          <View style={styles.row}>
            <Text style={styles.name}>{name}</Text>
            <Text type="bodyStrong">{Math.round(share * 100)}%</Text>
          </View>
          <Progress label={`${name}, share of the year`} value={share} />
        </View>
      ))}
      <View>
        {sums.map(([name, minor]) => (
          <View key={name} style={[styles.row, styles.sum]}>
            <Text style={styles.name}>{name}</Text>
            <Text type="bodyStrong">{formatMoney({ minor, currency: CURRENCY })}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  payer: { gap: space[8] },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[12] },
  name: { flex: 1 },
  sum: { paddingVertical: space[12], borderTopWidth: 1, borderTopColor: colors.line },
}));
