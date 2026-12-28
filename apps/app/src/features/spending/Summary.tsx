import { formatMoney } from '@love/core';
import { View } from 'react-native';

import { Amount, Card, makeStyles, Progress, space, Text } from '../../ui';
import { CURRENCY, whole } from '../items/items';
import { percent } from './spending';
import type { SpendingPageState } from './useSpendingPage';

/** On the phone, the shares are in the groups instead. */
export function Summary({ spending, sections, year, wide, hasIncome, taxed }: Pick<SpendingPageState, 'spending' | 'sections' | 'year' | 'wide' | 'hasIncome' | 'taxed'>) {
  const styles = useStyles();
  const { total, oneTime, perMonth, even, problem } = spending;
  const line = (name: string, minor: number) => (
    <View style={styles.row}>
      <Text style={styles.name}>{name}</Text>
      <Text>{formatMoney(whole(minor))}</Text>
    </View>
  );
  return (
    <Card>
      <View>
        <Text color="inkMuted">{even ? 'Planned every month' : 'Planned a month, on average'}</Text>
        <Amount type="amountLarge" money={whole(perMonth.regular)} />
        <Text color="inkMuted">
          {formatMoney({ minor: total, currency: CURRENCY })} in {year}
          {oneTime > 0 && ', with one-time spending'}
        </Text>
      </View>

      {wide && total > 0 && (
        <View style={styles.shares}>
          <Text type="subheading">Share of the year</Text>
          {sections.map(({ group = 'One-time', share }) => (
            <View key={group} style={styles.share}>
              <View style={styles.row}>
                <Text>{group}</Text>
                <Text type="bodyStrong">{percent(share)}</Text>
              </View>
              <Progress label={`${group}, share of the year`} value={share} />
            </View>
          ))}
        </View>
      )}

      <View style={styles.free}>
        {problem !== undefined ? (
          <Text role="alert" color="loss">
            {problem} Change it on the Taxes screen to see what is free to invest or save.
          </Text>
        ) : hasIncome ? (
          <>
            {wide && line(taxed ? 'Average income after tax' : 'Average income before tax', perMonth.income)}
            {wide && line('Spending', -perMonth.regular)}
            {wide && oneTime > 0 && line('One-time, spread over 12 months', -perMonth.oneTime)}
            <View style={styles.row}>
              <Text type="bodyStrong" style={styles.name}>
                Free to invest or save
              </Text>
              <Amount type="amount" money={whole(perMonth.free)} color={perMonth.free < 0 ? 'loss' : 'profit'} />
            </View>
            <Text type="small" color="inkMuted">
              {taxed ? 'A month on average.' : 'A month on average, before tax. Choose how you are taxed on the Taxes screen.'}
            </Text>
          </>
        ) : (
          <Text color="inkSoft">Add your income to see what is free to invest or save.</Text>
        )}
      </View>
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  shares: { gap: space[16] },
  share: { gap: space[8] },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[12] },
  name: { flex: 1 },
  free: { gap: space[12], paddingTop: space[20], borderTopWidth: 1, borderTopColor: colors.line },
}));
