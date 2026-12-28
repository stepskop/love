import { formatMoney, yearOf, type PlanPeriod } from '@love/core';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { chosen } from '../../ui/choice';
import { makeStyles, radius, space, Stripes, Text, useTheme, type ColorName } from '../../ui';
import { CURRENCY, monthName, shortName } from '../items/items';
import { inWholeThousands, periodName } from './overview';

const HEIGHT = { wide: 270, narrow: 176 };
/** Bars don't get wider than this when there are only a few. */
const WIDEST = 64;
const GAP = 2;
/** Of one character under a column. */
const LETTER = 7;

type Bar = 'chartIncome' | 'stripes' | 'dashed' | 'chartSpending' | 'chartOnce' | 'chartInvesting';

const IN: [Bar, (period: PlanPeriod) => number][] = [
  ['dashed', ({ postponed }) => postponed],
  ['stripes', ({ invoiceOnly }) => invoiceOnly],
  ['chartIncome', ({ toBank }) => toBank],
];
const OUT: [Bar, (period: PlanPeriod) => number][] = [
  ['chartSpending', ({ taxes, regularSpending }) => taxes + regularSpending],
  ['chartOnce', ({ oneTimeSpending }) => oneTimeSpending],
  ['chartInvesting', ({ investing }) => investing],
];

interface ChartProps {
  periods: PlanPeriod[];
  /** Months after it are a projection. */
  year: number;
  picked: string;
  onPick(period: string): void;
}

/** Money in above the line and out below it, on one scale. Free money is written under each column. */
export function Chart({ periods, year, picked, onPick }: ChartProps) {
  const styles = useStyles();
  const { wide } = useTheme();
  const height = wide ? HEIGHT.wide : HEIGHT.narrow;
  // Deductions can be more than the income of a month. There is nothing to draw then.
  const barsOf = (all: typeof IN, period: PlanPeriod) => all.map(([bar, size]) => [bar, Math.max(0, size(period))] as const).filter(([, minor]) => minor > 0);
  const most = (all: typeof IN) => Math.max(0, ...periods.map((period) => barsOf(all, period).reduce((sum, [, minor]) => sum + minor, 0)));
  const [up, down] = [most(IN), most(OUT)];
  const scale = height / Math.max(up + down, 1);
  const letters = Math.max(...periods.map(({ freeMoney }) => inWholeThousands(freeMoney).length));
  return (
    <ScrollView horizontal contentContainerStyle={styles.columns} showsHorizontalScrollIndicator={false}>
      {periods.map((period) => {
        const name = period.period;
        const on = name === picked;
        const pale = Number(name.slice(0, 4)) > year && styles.pale;
        const bars = (all: typeof IN) => barsOf(all, period).map(([bar, minor]) => <Segment key={bar} bar={bar} height={minor * scale} />);
        return (
          <Pressable
            key={name}
            role="button"
            aria-label={`${periodName(name, year)}, free money ${formatMoney({ minor: period.freeMoney, currency: CURRENCY })}`}
            {...chosen(on)}
            onPress={() => onPick(name)}
            style={[styles.column, { minWidth: Math.max(26, letters * LETTER + space[4]) }, on && styles.on]}
          >
            <View style={[styles.up, pale, { height: up * scale + 3 * GAP }]}>{bars(IN)}</View>
            <View style={styles.line} />
            <View style={[styles.down, pale, { height: down * scale + 3 * GAP }]}>{bars(OUT)}</View>
            <View style={[styles.name, on && styles.nameOn]}>
              <Text type={wide ? 'small' : 'caption'} strong color={on ? 'onInk' : 'ink'} numberOfLines={1}>
                {name.length === 4 ? name : shortName(name)}
              </Text>
            </View>
            <Text type={wide ? 'small' : 'caption'} strong color={period.freeMoney < 0 ? 'loss' : 'profit'} numberOfLines={1}>
              {inWholeThousands(period.freeMoney)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function Segment({ bar, height }: { bar: Bar; height: number }) {
  const styles = useStyles();
  const { colors } = useTheme();
  // Something small is still something.
  const size = { height: Math.max(2, height - GAP) };
  if (bar === 'dashed') return <View style={[styles.bar, styles.dashed, size]} />;
  if (bar === 'stripes') {
    return (
      <View style={[styles.bar, styles.striped, size]}>
        <Stripes width={WIDEST} height={HEIGHT.wide} />
      </View>
    );
  }
  return <View style={[styles.bar, size, { backgroundColor: colors[bar] }]} />;
}

/** What the colors mean. Only those that are in the chart. */
export function Legend({ periods, postponedTo, title }: { periods: PlanPeriod[]; postponedTo?: string; title: string }) {
  const styles = useStyles();
  const { wide, colors } = useTheme();
  const names: Record<Bar, string> = {
    chartIncome: 'Reaches your bank',
    stripes: 'On the invoice only',
    dashed: postponedTo === undefined ? 'Postponed' : `Postponed to ${monthName(postponedTo)}`,
    chartSpending: 'Taxes and regular spending',
    chartOnce: 'One-time spending',
    chartInvesting: 'Investing',
  };
  const shown = [...[...IN].reverse(), ...OUT].filter(([, size]) => periods.some((period) => size(period) > 0)).map(([bar]) => bar);
  const key = (bar: Bar): ReactNode => {
    if (bar === 'dashed') return <View style={[styles.key, styles.dashed]} />;
    if (bar === 'stripes') {
      return (
        <View style={[styles.key, styles.striped]}>
          <Stripes width={space[14]} height={space[14]} />
        </View>
      );
    }
    return <View style={[styles.key, { backgroundColor: colors[bar satisfies ColorName] }]} />;
  };
  return (
    <View style={styles.legend}>
      {wide && (
        <Text type="small" strong>
          {title}
        </Text>
      )}
      {shown.map((bar) => (
        <View key={bar} style={styles.named}>
          {key(bar)}
          <Text type="small" color="inkSoft">
            {names[bar]}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Whether something is after the planned year. */
export const hasProjection = (periods: PlanPeriod[], year: number) => periods.some(({ period }) => yearOf(period) > year);

const useStyles = makeStyles(({ colors, wide }) => ({
  columns: { flexGrow: 1 },
  column: { flex: 1, alignItems: 'center', paddingTop: space[8], paddingBottom: space[12], borderRadius: radius.row },
  on: { backgroundColor: colors.accentTint },
  up: { width: '100%', paddingHorizontal: wide ? space[8] : GAP, alignItems: 'center', justifyContent: 'flex-end', gap: GAP, paddingBottom: GAP },
  down: { width: '100%', paddingHorizontal: wide ? space[8] : GAP, alignItems: 'center', gap: GAP, paddingTop: GAP },
  pale: { opacity: 0.55 },
  line: { width: '100%', height: 1, backgroundColor: colors.controlEdge },
  bar: { width: '100%', maxWidth: WIDEST, borderRadius: radius.bar, overflow: 'hidden' },
  striped: { backgroundColor: colors.buttonQuiet },
  dashed: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.chartOnce },
  name: { marginTop: space[8], marginBottom: space[4], paddingVertical: 2, paddingHorizontal: wide ? space[8] : 1, borderRadius: radius.chip },
  nameOn: { backgroundColor: colors.ink },
  legend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[20], rowGap: space[8] },
  named: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  key: { width: space[14], height: space[14], borderRadius: radius.bar, overflow: 'hidden' },
}));
