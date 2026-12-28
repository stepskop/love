import { formatMoney } from '@love/core';
import { View } from 'react-native';

import { Amount, Card, makeStyles, Progress, radius, space, Text, useTheme } from '../../ui';
import { CURRENCY, shortNames, whole } from '../items/items';
import { bestMonths } from './income';
import type { IncomePageState } from './useIncomePage';

const CHART = 104;
const money = (minor: number) => formatMoney({ minor, currency: CURRENCY });

/** The year, beside the list on a wide screen. */
export function Summary({ streams, totals, year }: Pick<IncomePageState, 'streams' | 'totals' | 'year'>) {
  const styles = useStyles();
  const { invoiced, invoiceOnly, toBank, months } = totals;
  const best = bestMonths(months);
  // An invoice from December can be paid in January.
  const otherYear = toBank - (invoiced - invoiceOnly);
  const payers = streams.map((stream) => ({ id: stream.id, name: stream.name, share: toBank > 0 ? stream.toBank / toBank : 0 }));
  const line = (name: string, text: string) => (
    <View style={[styles.row, styles.line]}>
      <Text style={styles.name}>{name}</Text>
      <Text type="bodyStrong" style={styles.value}>
        {text}
      </Text>
    </View>
  );
  return (
    <Card>
      <View>
        <Text color="inkMuted">Reaches your bank in {year}</Text>
        <Amount type="amountLarge" money={{ minor: toBank, currency: CURRENCY }} color={toBank < 0 ? 'loss' : 'profit'} />
        <Text color="inkMuted">{formatMoney(whole(toBank / 12))} a month on average, before postponing</Text>
      </View>

      {toBank > 0 && <Months months={months} />}

      <View>
        {line('Invoiced', money(invoiced))}
        {invoiceOnly !== 0 && line('On the invoice only', money(-invoiceOnly))}
        {otherYear !== 0 && line('Paid in a different year', money(otherYear))}
        {best.length > 0 && line(best.length === 1 ? 'Best month' : 'Best months', best.map((i) => shortNames[i]).join(', '))}
      </View>

      {toBank > 0 && payers.length > 1 && (
        <View style={styles.payers}>
          <Text type="subheading">Who pays you</Text>
          {payers.map(({ id, name, share }) => (
            <View key={id} style={styles.payer}>
              <View style={styles.row}>
                <Text style={styles.name}>{name}</Text>
                <Text type="bodyStrong">{Math.round(share * 100)}%</Text>
              </View>
              <Progress label={`${name}, share of the year`} value={share} />
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

function Months({ months }: { months: number[] }) {
  const styles = useStyles();
  const { scale } = useTheme();
  const most = Math.max(...months);
  return (
    <View role="img" aria-label={months.map((minor, i) => `${shortNames[i]} ${money(minor)}`).join(', ')} style={styles.months}>
      {months.map((minor, i) => (
        <View key={i} style={styles.month}>
          <View style={[styles.bar, { height: Math.max(2, (CHART * scale * minor) / most) }]} />
          <Text type="caption" color="inkSoft">
            {shortNames[i]![0]}
          </Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[12] },
  line: { paddingVertical: space[12], borderBottomWidth: 1, borderBottomColor: colors.line },
  name: { flex: 1 },
  value: { flexShrink: 0, textAlign: 'right' },
  months: { flexDirection: 'row', alignItems: 'flex-end', gap: space[4] },
  month: { flex: 1, alignItems: 'center', gap: space[4] },
  bar: { width: '100%', borderRadius: radius.bar, backgroundColor: colors.chartIncome },
  payers: { gap: space[16] },
  payer: { gap: space[8] },
}));
