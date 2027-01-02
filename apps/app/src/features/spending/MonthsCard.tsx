import { formatMoney, yearOf } from '@love/core';
import { View } from 'react-native';

import { Amount, Button, Card, FoldingList, makeStyles, space, Text, useTheme } from '../../ui';
import { FormRow } from '../items/FormRow';
import { CURRENCY, nameOf } from '../items/items';
import { PickedMonth } from '../items/PickedMonth';
import { Swatch } from '../overview/Chart';
import { MonthsChart } from './MonthsChart';
import { describeOnce } from './spending';
import type { SpendingPageState } from './useSpendingPage';

/** What is paid in each month of a year, and the one-time expenses of the picked one. */
export function MonthsCard(page: SpendingPageState) {
  const styles = useStyles();
  const { months, paid, picked, now, wide, once, saved, onPick, onOpen } = page;
  const money = (minor: number) => ({ minor, currency: CURRENCY });
  const oneTime = money(paid.oneTime);
  return (
    <Card>
      <PickedMonth {...page}>
        <Amount type="amount" money={money(paid.regular + paid.oneTime)} />
      </PickedMonth>
      <View style={styles.legend}>
        <Key bar="chartSpending" name="Regular" minor={paid.regular} />
        <Key bar="chartOnce" name="One-time" minor={paid.oneTime} />
      </View>
      <MonthsChart months={months} picked={picked} now={now} onPick={onPick} />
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
          <Amount money={oneTime} />
        </View>
        <View style={styles.list}>
          {once.length === 0 && (
            <View style={styles.nothing}>
              <Text color="inkMuted">No one-time expenses</Text>
            </View>
          )}
          {/* Another month has its own lines. */}
          <FoldingList key={picked}>
            {once.map(({ item, minor }) => (
              <FormRow key={item.id} name={item.name} detail={describeOnce(item, yearOf(picked))} saved={saved === item.id} onPress={() => onOpen({ what: 'item', id: item.id })}>
                <Amount money={money(minor)} />
              </FormRow>
            ))}
          </FoldingList>
        </View>
        <Button label="Add one-time expense" look="text" onPress={() => onOpen({ what: 'new' })} />
      </View>
    </Card>
  );
}

/** In two lines on the phone, where long amounts beside each other would sometimes fit and sometimes not. */
function Key({ bar, name, minor }: { bar: 'chartSpending' | 'chartOnce'; name: string; minor: number }) {
  const styles = useStyles();
  const { wide } = useTheme();
  return (
    <View style={styles.key}>
      <Swatch bar={bar} />
      <Text type="small" color="inkSoft">
        {name}
        {wide ? ', ' : '\n'}
        {formatMoney({ minor, currency: CURRENCY })}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  legend: { flexDirection: 'row', gap: space[20] },
  key: { flexDirection: 'row', alignItems: 'center', gap: space[8], ...(!wide && { flex: 1 }) },
  once: { paddingTop: wide ? 0 : space[8] },
  title: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[16], paddingBottom: space[12], borderBottomWidth: 1, borderBottomColor: colors.line },
  // Room for two, so that the plan keeps its place in most months.
  list: { minHeight: wide ? 138 : 136 },
  nothing: { position: 'absolute', paddingVertical: space[14] },
}));
