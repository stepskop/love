import type { PlanPeriod } from '@love/core';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Amount, Button, Card, FoldingList, Icon, ListRow, makeStyles, Note, Press, radius, size, space, Text, useTheme } from '../../ui';
import { CURRENCY, nameOf } from '../items/items';
import { useFormsContext } from '../items/FormsProvider';
import { canCount } from '../plan/plan';
import { isTaxed } from '../taxes/taxes';
import { SpendingForm } from '../spending/SpendingForm';
import { Swatch } from './Chart';
import { firstMonthOf, type OverviewState } from './useOverview';
import { describeInvesting, linesOf, periodName } from './overview';

/** Beside the chart on a wide screen. */
export function Period(page: OverviewState) {
  const { overview, period, year } = page;
  if (!period) return null;
  return (
    <Card tall title={`Where ${periodName(period.period, year, overview.shown)} goes`}>
      <Where {...page} period={period} />
      <Once {...page} name={period.period} />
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

/** Where the money of the chosen month or year goes. It also explains the colors of the chart. */
function Where({ overview, period, data, once }: OverviewState & { period: PlanPeriod }) {
  const styles = useStyles();
  const { leave } = useFormsContext();
  const { added, freeMoney } = period;
  const invested = describeInvesting(canCount(data) ? data.autoInvest : undefined, period.period, overview.shown!);
  const taxed = overview.problem === undefined && isTaxed(data.uses);
  return (
    <View>
      {linesOf(overview, period, taxed, once.map(({ name }) => name), invested).map(({ bar, name, detail, minor, aside, overridden }) => (
        <View key={bar} style={styles.line}>
          <View style={styles.color}>
            <Swatch bar={bar} />
          </View>
          <View style={styles.words}>
            <View style={styles.nameAndAmount}>
              <Text type="bodyStrong" style={styles.name}>
                {name}
              </Text>
              <Amount money={{ minor, currency: CURRENCY }} sign={bar === 'chartIncome'} color={aside ? 'inkMuted' : 'ink'} style={styles.minor} />
            </View>
            <Text type="small" color="inkMuted">
              {detail}
            </Text>
            {overridden && <Button label="Edit override" look="text" onPress={() => leave(() => router.navigate('/investments'))} />}
          </View>
        </View>
      ))}
      <View style={styles.added}>
        <Text type="bodyStrong">{added < 0 ? 'Taken from free money' : 'Added to free money'}</Text>
        <Amount type="amount" money={{ minor: added, currency: CURRENCY }} color={added < 0 ? 'loss' : 'profit'} />
      </View>
      {/* Below zero, the warning over the chart says more. */}
      {added < 0 && freeMoney >= 0 && (
        <View style={styles.short}>
          <Note>More goes out than comes in, so your free money covers the difference.</Note>
        </View>
      )}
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

/** On the phone in its own card. */
export function OnceCard(page: OverviewState) {
  const { period } = page;
  return (
    period && (
      <Card>
        <Once {...page} name={period.period} />
      </Card>
    )
  );
}

function Once({ name, overview, once, start, now, year, editing, saved, onEdit, saveOnce, removeOnce, close }: OverviewState & { name: string }) {
  const styles = useStyles();
  const { wide } = useTheme();
  const form = editing?.what === 'once' ? editing : undefined;
  const item = once.find(({ id }) => id === form?.id);
  const isYear = name.length === 4;
  return (
    <View style={styles.once}>
      <Text type="bodyStrong" role="heading" aria-level={wide ? 3 : 2}>
        {wide ? 'One-time expenses' : `One-time expenses in ${periodName(name, year, overview.shown)}`}
      </Text>
      <View>
        {/* Another month has its own lines. */}
        <FoldingList key={name}>
          {once.map((one) => (
            <ListRow key={one.id} name={one.name} detail={isYear ? nameOf(one.month) : undefined} saved={saved === one.id} onPress={() => onEdit({ what: 'once', id: one.id })}>
              <Amount money={{ minor: one.amount.minor, currency: CURRENCY }} />
            </ListRow>
          ))}
        </FoldingList>
        <Button label="Add one-time expense" look="text" onPress={() => onEdit({ what: 'once' })} />
      </View>
      {form && (item || form.id === undefined) && (
        <SpendingForm
          key={item?.id ?? 'new'}
          onlyOnce
          item={item && withoutMonth(item)}
          month={firstMonthOf(name, overview.shown?.from ?? start.month)}
          year={isYear ? Number(name) : Math.max(year, Number(name.slice(0, 4)))}
          now={now}
          title={item?.name ?? 'New one-time expense'}
          onSave={(fields) => saveOnce(item?.id, fields)}
          onRemove={item && (() => removeOnce(item))}
          onClose={close}
        />
      )}
    </View>
  );
}

const withoutMonth = <T extends { month: string }>({ month: _, ...item }: T) => item;

const useStyles = makeStyles(({ colors, wide }) => ({
  line: { flexDirection: 'row', gap: space[12], paddingVertical: wide ? space[8] : space[12], borderBottomWidth: 1, borderBottomColor: colors.line },
  color: { paddingTop: space[4] },
  words: { flex: 1 },
  name: { flexShrink: 1 },
  minor: { flexShrink: 0 },
  nameAndAmount: { flexDirection: 'row', justifyContent: 'space-between', columnGap: space[12] },
  added: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: space[16], paddingTop: space[16] },
  short: { marginTop: space[12] },
  once: { gap: space[8], ...(wide && { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space[20] }) },
  move: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: size.touch, height: size.touch, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.field },
  off: { opacity: 0.4 },
}));
