import { formatMoney, yearOf, type PlanPeriod } from '@love/core';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Amount, Button, Card, Icon, makeStyles, Press, radius, Saved, size, space, Text, useTheme } from '../../ui';
import { CURRENCY } from '../items/items';
import { useFormsContext } from '../items/FormsProvider';
import { canCount } from '../plan/plan';
import { isTaxed } from '../taxes/taxes';
import { Swatch } from './Chart';
import type { OverviewState } from './useOverview';
import { describeCorrected } from './corrections';
import { describeInvesting, isCountedBack, isShown, linesOf, periodName, sizeOf } from './overview';
import { WideAs } from './WideAs';

/** Beside the chart on a wide screen. */
export function Period(page: OverviewState) {
  const { period } = page;
  if (!period) return null;
  // The month is the title of the page.
  return (
    <Card tall title="Where it goes">
      <Where {...page} period={period} />
    </Card>
  );
}

/** Under the chart on the phone, in the same card. */
export function PeriodUnderChart(page: OverviewState) {
  const styles = useStyles();
  const { overview, period, year, onPick } = page;
  if (!period) return null;
  const { periods } = overview;
  const at = periods.indexOf(period);
  return (
    <>
      <View style={styles.move}>
        <Arrow to={periods[at - 1]?.period} name="back" year={year} onPick={onPick} />
        <Text type="heading">{periodName(period.period, year, overview.shown)}</Text>
        <Arrow to={periods[at + 1]?.period} name="forward" year={year} onPick={onPick} />
      </View>
      <Where {...page} period={period} />
    </>
  );
}

/** Where the money of the chosen month or year goes. It also explains the colors of the chart. It is as tall for every month and range, so that nothing under it moves. */
function Where({ overview, period, data, year, bars, saved, onEdit }: OverviewState & { period: PlanPeriod }) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { leave } = useFormsContext();
  const { added } = period;
  const invested = describeInvesting(canCount(data) ? data.autoInvest : undefined, period.period, overview.shown!);
  const corrected = describeCorrected(data, period, year);
  const correctedIn = periodName(period.period, year);
  const taxed = overview.problem === undefined && isTaxed(data.uses);
  const all = linesOf(overview, period, taxed, bars, invested, corrected);
  // The space of the others is above the correction, so that it and the total stay where they are.
  const lines = [...all.filter((line) => isShown(line) && line.bar !== 'ink'), ...all.filter((line) => !isShown(line)), ...all.filter(({ bar }) => bar === 'ink')];
  return (
    <View style={styles.all}>
      {lines.map(({ bar, name, detail, minor, aside, overridden, correct }) => (
        <View key={bar} aria-hidden={!isShown({ bar, minor, overridden })} style={[styles.line, !isShown({ bar, minor, overridden }) && styles.empty, bar === 'ink' && styles.last]}>
          <View style={styles.color}>
            <Swatch bar={bar} />
          </View>
          <View style={styles.words}>
            <View style={styles.nameAndAmount}>
              <Text type="bodyStrong" style={styles.name} numberOfLines={wide ? undefined : 1}>
                {name}
              </Text>
              <View style={styles.minor}>
                <Amount money={{ minor, currency: CURRENCY }} sign={bar === 'chartIncome' || bar === 'ink'} color={aside ? 'inkMuted' : 'ink'} style={styles.right} />
                {/* So that the name has as many lines in every month. */}
                <WideAs type="bodyStrong" texts={overview.periods.map((one) => formatMoney({ minor: -Math.abs(sizeOf(bar, one)), currency: CURRENCY }))} />
              </View>
            </View>
            <View style={styles.detail}>
              <Text type="small" color="inkMuted" style={styles.name} numberOfLines={1}>
                {detail}
              </Text>
              {overridden && (
                <View style={styles.edit}>
                  <Button label="Edit" fullLabel="Edit override" look="text" onPress={() => leave(() => router.navigate('/investments'))} />
                </View>
              )}
              {correct && (
                <View style={[styles.edit, styles.correct]}>
                  <Button label={correct} fullLabel={`${correct} ${correct === 'Set' ? 'a' : 'the'} correction in ${correctedIn}`} look="text" onPress={() => onEdit({ what: 'correction', month: period.period })} />
                  {saved === `correction ${period.period}` && <Saved />}
                </View>
              )}
            </View>
          </View>
        </View>
      ))}
      <View style={styles.added}>
        <Text type="bodyStrong">{added < 0 ? 'Taken from free money' : 'Added to free money'}</Text>
        <Amount type="amount" money={{ minor: added, currency: CURRENCY }} color={added < 0 ? 'loss' : 'profit'} />
        <Text type="small" color="inkMuted">
          {yearOf(period.period) > year ? 'Projected from your regular plan' : isCountedBack(period.period, overview, data.corrections) ? 'Counted back from what you had' : added < 0 ? 'More goes out than comes in' : 'Stays with you after all of the above'}
        </Text>
      </View>
    </View>
  );
}

function Arrow({ to, name, year, onPick }: { to: string | undefined; name: 'back' | 'forward'; year: number; onPick(period: string): void }) {
  const styles = useStyles();
  return (
    <Press
      hover="shade"
      role="button"
      aria-label={to === undefined ? (name === 'back' ? 'Nothing before' : 'Nothing after') : periodName(to, year)}
      disabled={to === undefined}
      onPress={() => to !== undefined && onPick(to)}
      style={[styles.arrow, to === undefined && styles.off]}
    >
      <Icon name={name} />
    </Press>
  );
}

/** Above and under a line on a wide screen, so that all of them fit beside the chart. */
const LINE = 7;

const useStyles = makeStyles(({ colors, wide }) => ({
  // Beside a taller chart, the correction and the total are still at the bottom.
  all: { flexGrow: 1 },
  last: { marginTop: 'auto' },
  // The phone has just enough room for the longest name.
  line: { flexDirection: 'row', gap: wide ? space[12] : space[8], paddingVertical: wide ? LINE : space[12], borderBottomWidth: 1, borderBottomColor: colors.line },
  empty: { opacity: 0, pointerEvents: 'none' },
  color: { paddingTop: space[4] },
  words: { flex: 1 },
  name: { flexShrink: 1 },
  minor: { flexShrink: 0 },
  right: { textAlign: 'right' },
  nameAndAmount: { flexDirection: 'row', justifyContent: 'space-between', columnGap: wide ? space[12] : space[4] },
  detail: { flexDirection: 'row', alignItems: 'center', columnGap: space[12] },
  /** The button is taller than the line, and doesn't make it taller. */
  edit: { marginVertical: -space[12] },
  correct: { flexDirection: 'row', alignItems: 'center', columnGap: space[12] },
  added: { paddingTop: space[16] },
  move: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: size.touch, height: size.touch, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.field },
  off: { opacity: 0.4 },
}));
