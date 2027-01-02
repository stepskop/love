import { formatMoney } from '@love/core';
import { View } from 'react-native';

import { Amount, Button, Card, FoldingList, IncomeMark, makeStyles, space, Text } from '../../ui';
import { FormRow } from '../items/FormRow';
import { CURRENCY, nameOf } from '../items/items';
import { PickedMonth } from '../items/PickedMonth';
import { Key, MonthsChart, type Column } from '../spending/MonthsChart';
import { describeOnce } from './income';
import type { IncomePageState } from './useIncomePage';

const money = (minor: number) => ({ minor, currency: CURRENCY });

/** What reaches the bank in each month of a year, and the one-time income of the picked one. */
export function MonthsCard(page: IncomePageState) {
  const styles = useStyles();
  const { shown, paid, picked, now, wide, once, saved, onPick, onOpen } = page;
  const columns = shown.months.map(({ month, regular, oneTime, postponed }): Column => ({
    month,
    total: regular + oneTime,
    // A deduction isn't drawn. It makes the regular pay lower.
    parts: [['dashed', postponed], ['chartIncomeOnce', Math.min(oneTime, regular + oneTime)], ['chartIncome', regular + Math.min(0, oneTime)]],
    more: [oneTime !== 0 && `one-time ${formatMoney(money(oneTime))}`, postponed !== 0 && `postponed ${formatMoney(money(postponed))}`].filter(Boolean).join(', '),
  }));
  const total = paid.regular + paid.oneTime;
  return (
    <Card>
      <PickedMonth intro="In the bank in" {...page}>
        <Amount type="amount" money={money(total)} color={total < 0 ? 'loss' : 'profit'} />
      </PickedMonth>
      <View style={styles.legend}>
        <Key bar="chartIncome" name="Regular" minor={paid.regular} />
        <Key bar="chartIncomeOnce" name="One-time" minor={paid.oneTime} />
        <Key bar="dashed" name="Postponed" minor={paid.postponed} />
      </View>
      <MonthsChart months={columns} picked={picked} now={now} onPick={onPick} />
      {wide && (
        <Text type="small" color="inkMuted">
          In thousands of Kč
        </Text>
      )}
      <View style={styles.once}>
        <View style={styles.title}>
          <Text type="subheading" aria-level={3}>
            One-time in {nameOf(picked)}
          </Text>
          <Amount money={money(paid.oneTime)} />
        </View>
        <View style={styles.list}>
          {once.length === 0 && (
            <View style={styles.nothing}>
              <Text color="inkMuted">Nothing one-time this month</Text>
            </View>
          )}
          {/* Another month has its own lines. */}
          <FoldingList key={picked}>
            {once.map((one) => (
              <FormRow
                key={one.item.id}
                name={one.item.name}
                detail={describeOnce(one, picked)}
                mark={<IncomeMark reachesBank={one.item.reachesBank} once />}
                saved={saved === one.item.id}
                onPress={() => onOpen({ what: 'item', id: one.item.id })}
              >
                <Amount money={money(one.minor)} />
              </FormRow>
            ))}
          </FoldingList>
        </View>
        <Button label="Add one-time pay or deduction" look="text" onPress={() => onOpen({ what: 'new-once' })} />
      </View>
    </Card>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  legend: { flexDirection: 'row', gap: wide ? space[20] : space[12] },
  once: { paddingTop: wide ? 0 : space[8] },
  title: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[16], paddingBottom: space[12], borderBottomWidth: 1, borderBottomColor: colors.line },
  // Room for two, as on Expenses.
  list: { minHeight: wide ? 138 : 136 },
  nothing: { position: 'absolute', paddingVertical: space[14] },
}));
