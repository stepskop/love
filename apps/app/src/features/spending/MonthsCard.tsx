import { formatMoney, yearOf } from '@love/core';
import { View } from 'react-native';

import { Amount, Button, Card, FoldingList, Icon, makeStyles, Press, Progress, radius, size, space, Text, useTheme } from '../../ui';
import { FormRow } from '../items/FormRow';
import { CURRENCY, monthName, nameOf } from '../items/items';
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
      <View style={styles.top}>
        <View style={styles.month}>
          <Text color="inkMuted" role="heading" aria-level={2}>
            {monthName(picked)}
          </Text>
          <Amount type="amount" money={money(paid.regular + paid.oneTime)} />
        </View>
        <Years {...page} />
      </View>
      <View style={styles.columns}>
        <View style={styles.chart}>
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
        </View>
        <Shares {...page} />
      </View>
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

/** Of the whole year, so it stays the same when another month is picked. */
function Shares({ shares, picked }: SpendingPageState) {
  const styles = useStyles();
  return (
    <View style={styles.shares}>
      <Text type="subheading" aria-level={3}>
        Share of {picked.slice(0, 4)}
      </Text>
      {shares.map(({ name, share }) => (
        <View key={name} style={styles.share}>
          <View style={styles.name}>
            <Text>{name}</Text>
            <Text type="bodyStrong">{Math.round(share * 100)}%</Text>
          </View>
          <Progress label={`${name}, share of the year`} value={share} />
        </View>
      ))}
    </View>
  );
}

/** The year, with the one before and the one after it. */
function Years({ picked, onYear, firstYear, lastYear }: SpendingPageState) {
  const styles = useStyles();
  const year = yearOf(picked);
  const step = (to: number, label: string, icon: 'back' | 'forward') => {
    const off = to < firstYear || to > lastYear;
    return (
      <Press hover="shade" role="button" aria-label={label} disabled={off} onPress={() => onYear(to)} style={[styles.step, off && styles.off]}>
        <Icon name={icon} />
      </Press>
    );
  };
  return (
    <View style={styles.years}>
      {step(year - 1, 'Previous year', 'back')}
      <View style={styles.year}>
        <Text type="subheading" role="status">
          {String(year)}
        </Text>
      </View>
      {step(year + 1, 'Next year', 'forward')}
    </View>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[12] },
  month: { flexShrink: 1 },
  years: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  year: { minWidth: size.large, alignItems: 'center' },
  step: { width: size.touch, height: size.touch, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.field },
  off: { opacity: 0.4 },
  // Beside each other on a wide screen, under each other on the phone.
  columns: wide ? { flexDirection: 'row', alignItems: 'flex-start', gap: space[32] } : { gap: space[20] },
  chart: { gap: wide ? space[20] : space[14], ...(wide && { flex: 1 }) },
  shares: { gap: wide ? space[16] : space[12], ...(wide && { width: 300 }) },
  share: { gap: space[8] },
  name: { flexDirection: 'row', justifyContent: 'space-between', gap: space[12] },
  legend: { flexDirection: 'row', gap: space[20] },
  key: { flexDirection: 'row', alignItems: 'center', gap: space[8], ...(!wide && { flex: 1 }) },
  once: { paddingTop: wide ? 0 : space[8] },
  title: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[16], paddingBottom: space[12], borderBottomWidth: 1, borderBottomColor: colors.line },
  // Room for two, so that the plan keeps its place in most months.
  list: { minHeight: wide ? 138 : 136 },
  nothing: { position: 'absolute', paddingVertical: space[14] },
}));
