import { formatMoney, type TaxSetup, type TaxYear } from '@love/core';
import { View } from 'react-native';

import { Amount, Card, makeStyles, Progress, space, Text } from '../../ui';
import { whole } from '../items/items';
import { entriesOf, sumOf, whenPaid } from './taxes';

/** What a setup means for the whole year, beside it on a wide screen. */
export function SetupSummary({ setup, result, year }: { setup: TaxSetup; result: TaxYear; year: number }) {
  const styles = useStyles();
  const { income, taxes, kept, keptPerMonth } = result;
  if (income <= 0) {
    return (
      <Card>
        <Text color="inkSoft">Add your income to see how much of it you keep.</Text>
      </Card>
    );
  }
  const parts = [
    { key: 'kept', name: 'You keep', minor: kept },
    ...setup.rules.map(({ key, name }) => ({ key: `tax ${key}`, name, minor: sumOf(entriesOf(result, key)) })),
    { key: 'invoice', name: 'On the invoice only', minor: income - taxes - kept },
  ].filter(({ minor }) => minor !== 0);
  return (
    <Card>
      <View>
        <Text color="inkMuted">You keep in {year}</Text>
        <Amount type="amountLarge" money={whole(kept)} color={kept < 0 ? 'loss' : 'profit'} />
        <Text color="inkMuted">{formatMoney(whole(keptPerMonth))} a month on average</Text>
      </View>

      <View style={styles.parts}>
        <Text type="subheading">Where {formatMoney(whole(income))} goes</Text>
        {parts.map(({ key, name, minor }) => (
          <View key={key} style={styles.part}>
            <View style={styles.row}>
              <Text style={styles.name}>{name}</Text>
              <Text type="bodyStrong">{((minor / income) * 100).toFixed(1)}%</Text>
            </View>
            <Progress label={`${name}, share of income`} value={minor / income} quiet={key !== 'kept'} />
          </View>
        ))}
      </View>

      {taxes !== 0 && (
        <View>
          <Text type="subheading">When you pay</Text>
          {whenPaid(result).map(({ when, minor }) => (
            <View key={when} style={[styles.row, styles.line]}>
              <Text style={styles.name}>{when}</Text>
              <Text type="bodyStrong">{minor === undefined ? 'Changes' : formatMoney(whole(minor))}</Text>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  parts: { gap: space[16] },
  part: { gap: space[8] },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[12] },
  name: { flex: 1 },
  line: { paddingVertical: space[12], borderBottomWidth: 1, borderBottomColor: colors.line },
}));
