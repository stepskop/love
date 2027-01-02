import { addMonths, formatMoney, monthsBetween, yearOf, type Month, type PlanPeriod } from '@love/core';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Amount, Button, Card, makeStyles, Note, RangePills, Saved, Select, space, Text, useTheme, type Option, type Range } from '../../ui';
import { useFormsContext } from '../items/FormsProvider';
import { CURRENCY, monthName } from '../items/items';
import { Chart, EmptyChart, hasProjection } from './Chart';
import { isTaxed } from '../taxes/taxes';
import { afterWhat, endName, notCounted, periodName, type Invested, type RangeName } from './overview';
import { PeriodUnderChart } from './Period';
import { StartForm } from './StartForm';
import type { OverviewState } from './useOverview';
import { WideAs } from './WideAs';

/** How far a custom range can go. */
const YEARS_AHEAD = 30;
const kc = (minor: number) => formatMoney({ minor, currency: CURRENCY });

/** The main number, and the chart of the range. */
export function FreeMoney(page: OverviewState) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { overview, period, chosen, invested, investedByPeriod, year, now, start, range, onRange, onPick, onPoint, data, span } = page;
  const { periods, lowest, runsOut, byYear, shown } = overview;
  const investing = periods.some((one) => one.investing > 0);
  const titleOf = ({ period }: PlanPeriod) => {
    const ending = endName(period, year, shown);
    // The month or year is the title of the page.
    return `Free money at the end of ${byYear && ending !== period ? ending : byYear ? 'the year' : 'the month'}`;
  };
  const after = `${afterWhat(overview.problem === undefined && isTaxed(data.uses), investing)}${overview.problem === undefined ? '' : ', before taxes'}`;
  const aboutOf = ({ period }: PlanPeriod) => `${after}${yearOf(period) > year ? ', projected' : ''}`;
  const growthOf = ({ growth }: Invested) => `Growth from now ${kc(growth)}`;
  const allInvested = [...investedByPeriod.values()].filter((one) => one !== undefined);
  // From the past to the future.
  const ranges: Range<RangeName>[] = [
    { value: 'back', label: '−1Y', fullLabel: 'Last 12 months' },
    { value: 'year', label: String(year), fullLabel: `All of ${year}` },
    { value: '+6', label: '+6M', fullLabel: 'Next 6 months' },
    { value: '+12', label: '+1Y', fullLabel: 'Next 12 months' },
    { value: '+60', label: '+5Y', fullLabel: 'Next 5 years' },
    // Too much for the phone. It stays there if it is chosen and the window gets narrower.
    ...(wide || range === '+120' ? [{ value: '+120', label: '+10Y', fullLabel: 'Next 10 years' } as const] : []),
    { value: 'custom', icon: 'calendar', fullLabel: 'Choose months' },
  ];
  const choice = (
    <>
      <RangePills label="Range" value={range} options={ranges} onChange={onRange} />
      {range === 'custom' && <Custom {...page} />}
    </>
  );
  return (
    <Card tall={wide}>
      {period && lowest && (
        <View style={styles.top}>
          <View>
            <Text color="inkMuted">{titleOf(period)}</Text>
            <Amount type="amountHero" money={{ minor: period.freeMoney, currency: CURRENCY }} color={period.freeMoney < 0 ? 'loss' : 'profit'} />
            <Text color="inkMuted">
              {aboutOf(period)}
            </Text>
            <WideAs type="amountHero" texts={periods.map(({ freeMoney }) => kc(freeMoney))} />
            <WideAs texts={periods.flatMap((one) => [titleOf(one), aboutOf(one)])} />
          </View>
          <View>
            <Text color="inkMuted">{wide ? 'Lowest in this range' : 'Lowest'}</Text>
            <Text type="heading" color={lowest.freeMoney < 0 ? 'loss' : 'ink'} role="none">
              {kc(lowest.freeMoney)}
            </Text>
            <Text type="small" color="inkMuted">
              End of {periodName(lowest.period, year)}
            </Text>
          </View>
          {invested && (
            <View>
              <Text color="inkMuted">Total invested</Text>
              <Text type="heading" role="none">
                {kc(invested.value)}
              </Text>
              <Text type="small" color="inkMuted">
                {growthOf(invested)}
              </Text>
              <WideAs type="heading" texts={allInvested.map(({ value }) => kc(value))} />
              <WideAs type="small" texts={allInvested.map(growthOf)} />
            </View>
          )}
        </View>
      )}
      {runsOut !== undefined && <Note>{`Your free money runs out in ${periodName(runsOut, year)}. Cut expenses, ${investing ? 'pause investing, ' : ''}or move some expenses to a later month.`}</Note>}
      {period ? (
        <>
          {wide && (
            <View style={styles.about}>
              <Text type="small" strong role="heading" aria-level={2}>
                {byYear ? 'In and out each year' : 'In and out each month'}
              </Text>
              <Text type="small" color="inkSoft">
                Point at a {byYear ? 'year' : 'month'} to see where it goes, and click to keep it. The list explains the colors.
              </Text>
            </View>
          )}
          <Chart periods={periods} year={year} now={now} months={shown} shown={period.period} picked={chosen?.period} onPick={onPick} onPoint={onPoint} />
          {choice}
          {!wide && <PeriodUnderChart {...page} />}
        </>
      ) : (
        <>
          {/* As tall as with data, so that the ranges stay under the mouse or the finger. */}
          <View style={styles.top}>
            <View>
              <Text color="inkMuted">Free money</Text>
              <Text type="amountHero" color="inkMuted" aria-hidden>
                –
              </Text>
              <Text color="inkMuted">Before your plan starts</Text>
            </View>
            {/* Under the first one on the phone, as with data. */}
            <View aria-hidden style={!wide && styles.under}>
              <Text color="inkMuted">{wide ? 'Lowest in this range' : 'Lowest'}</Text>
              <Text type="heading" color="inkMuted" role="none">
                –
              </Text>
              <Text type="small"> </Text>
            </View>
          </View>
          {wide && (
            <Text type="small" strong role="heading" aria-level={2}>
              In and out each month
            </Text>
          )}
          <EmptyChart span={span} now={now} title="Nothing to show yet" text={`Your plan starts in ${monthName(start.month)}.`} />
          {choice}
        </>
      )}
      <Explanation {...page} />
    </Card>
  );
}

function Custom({ custom, onCustom, start, year }: OverviewState) {
  const styles = useStyles();
  const first = start.month < custom.from ? start.month : custom.from;
  const months = monthsBetween(first, `${year + YEARS_AHEAD}-12`);
  const options = (from: Month): Option<Month>[] => months.filter((month) => month >= from).map((month) => ({ value: month, label: monthName(month) }));
  return (
    <View style={styles.custom}>
      <View style={styles.month}>
        {/* The range stays as long when it would end before it starts. */}
        <Select
          label="From"
          value={custom.from}
          options={options(first)}
          onChange={(from) => onCustom({ from, ...(custom.to < from && { to: addMonths(from, 11) }) })}
        />
      </View>
      <View style={styles.month}>
        <Select label="To" value={custom.to} options={options(custom.from)} onChange={(to) => onCustom({ to })} />
      </View>
    </View>
  );
}

function Explanation({ overview: { periods, byYear, problem }, data, start, year, editing, saved, saveStart, close, onEdit }: OverviewState) {
  const styles = useStyles();
  const { wide } = useTheme();
  const missing = notCounted(data);
  const starts = `starts from ${kc(start.minor)} on 1 ${monthName(start.month)}.`;
  return (
    <View style={styles.explanation}>
      <Text type="small" color="inkMuted" style={styles.note}>
        {wide && periods.length > 0 ? `The number under each ${byYear ? 'year' : 'month'} is your free money at its end, in thousands of Kč. It ${starts}` : `Free money ${starts}`}
        {hasProjection(periods, year) && ` After ${year}, this is a projection that repeats your regular income, taxes${periods.some(({ investing }) => investing > 0) ? ', expenses and investing' : ' and expenses'}.`}
      </Text>
      <View style={styles.change}>
        <Button label="Edit" fullLabel="Edit what you start with" look="text" onPress={() => onEdit({ what: 'start' })} />
        {saved === 'start' && <Saved />}
      </View>
      {missing !== undefined && (
        <Text type="small" role="status" color="inkSoft" style={styles.missing}>
          {missing}
        </Text>
      )}
      <WithoutTaxes problem={problem} taxed={isTaxed(data.uses)} />
      {editing?.what === 'start' && <StartForm start={start} year={year} onSave={saveStart} onClose={close} />}
    </View>
  );
}

/** Free money would be too high for someone who pays taxes, so it is said here and not only on their own page. */
function WithoutTaxes({ problem, taxed }: { problem: string | undefined; taxed: boolean }) {
  const styles = useStyles();
  const { leave } = useFormsContext();
  if (problem === undefined && taxed) return null;
  const [label, to] = problem === undefined ? (['Set up taxes', '/taxes/presets'] as const) : (['Open taxes', '/taxes'] as const);
  return (
    <View style={[styles.missing, styles.taxes]}>
      <Text type="small" color="inkSoft" role={problem === undefined ? undefined : 'alert'} style={styles.note}>
        {problem ?? 'No taxes are taken off your income. Set them up if you’re a freelancer, or enter your pay before tax.'}
      </Text>
      <Button label={label} look="text" onPress={() => leave(() => router.navigate(to))} />
    </View>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  top: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space[20] },
  under: { width: '100%' },
  about: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[20], rowGap: space[4] },
  custom: { flexDirection: 'row', gap: space[12], maxWidth: wide ? 400 : undefined },
  month: { flex: 1 },
  explanation: { flexDirection: wide ? 'row' : 'column', flexWrap: 'wrap', alignItems: wide ? 'center' : 'stretch', columnGap: space[12] },
  note: { flexShrink: 1 },
  missing: { width: '100%' },
  taxes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[12] },
  change: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[16] },
}));
