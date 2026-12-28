import { formatMoney, type TaxYear } from '@love/core';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Amount, Card, makeStyles, Progress, space, Text, useTheme } from '../../ui';
import { whole } from '../items/items';
import { whenPaid, type YearOfTaxes } from './taxes';

type YearSummaryProps = Pick<YearOfTaxes, 'income' | 'kept' | 'keptPerMonth' | 'parts'> & {
  year: number;
  /** In a narrow column, or under other cards. */
  small?: boolean;
  children?: ReactNode;
};

/** What is kept in the whole year, and where the rest goes. */
export function YearSummary({ income, kept, keptPerMonth, parts, year, small = false, children }: YearSummaryProps) {
  const styles = useStyles();
  const { wide } = useTheme();
  if (income <= 0) {
    return (
      <Card>
        <Text color="inkSoft">Add your income to see how much of it you keep.</Text>
        {children}
      </Card>
    );
  }
  return (
    <Card>
      <View>
        <Text color="inkMuted">You keep in {year}</Text>
        <Amount type={wide && !small ? 'amountLarge' : 'amount'} money={whole(kept)} color={kept < 0 ? 'loss' : 'profit'} />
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
      {children}
    </Card>
  );
}

export function WhenPaid({ result }: { result: TaxYear }) {
  const styles = useStyles();
  return (
    <View>
      <Text type="subheading">When you pay</Text>
      {result.taxes === 0 ? (
        <Text color="inkSoft">Nothing to pay.</Text>
      ) : (
        whenPaid(result).map(({ when, minor }) => (
          <View key={when} style={[styles.row, styles.line]}>
            <Text style={styles.name}>{when}</Text>
            <Text type="bodyStrong">{minor === undefined ? 'Changes' : formatMoney(whole(minor))}</Text>
          </View>
        ))
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  parts: { gap: space[16] },
  part: { gap: space[8] },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[12] },
  name: { flex: 1 },
  line: { paddingVertical: space[12], borderBottomWidth: 1, borderBottomColor: colors.line },
}));
