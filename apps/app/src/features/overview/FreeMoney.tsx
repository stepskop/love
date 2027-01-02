import { addMonths, formatMoney, monthsBetween, yearOf, type Month, type PlanPeriod } from '@love/core';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Amount, Button, Card, IconButton, makeStyles, RangePills, Select, size, space, Text, useTheme, type Option, type Range } from '../../ui';
import { useFormsContext } from '../items/FormsProvider';
import { CURRENCY, shortName } from '../items/items';
import { Chart, hasProjection } from './Chart';
import { YEARS_BACK } from '../items/MonthSelect';
import { isTaxed } from '../taxes/taxes';
import { afterWhat, endName, inWords, isCountedBack, notCounted, periodName, shortPeriod, type Invested, type RangeName } from './overview';
import { CorrectionForm } from './CorrectionForm';
import { PeriodUnderChart } from './Period';
import type { OverviewState } from './useOverview';
import { WideAs } from './WideAs';

/** How far a custom range can go. */
const YEARS_AHEAD = 30;
const kc = (minor: number) => formatMoney({ minor, currency: CURRENCY });

/** The main number, and the chart of the range. */
export function FreeMoney(page: OverviewState) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { overview, period, chosen, invested, invests, investedByPeriod, year, now, range, onRange, onPick, onPoint, data, bars } = page;
  const { periods, lowest, runsOut, byYear, shown } = overview;
  const investing = periods.some((one) => one.investing > 0);
  const saves = bars.includes('chartSavings');
  const titleOf = ({ period }: PlanPeriod) => {
    const ending = endName(period, year, shown);
    // The month or year is the title of the page.
    return `Free money at the end of ${byYear && ending !== period ? ending : byYear ? 'the year' : 'the month'}`;
  };
  const taxed = overview.problem === undefined && isTaxed(data.uses);
  // All of it is too long for the phone.
  const after = `${saves && !wide ? 'After everything listed below' : afterWhat(taxed, investing, saves)}${overview.problem === undefined ? '' : ', before taxes'}`;
  const aboutOf = ({ period }: PlanPeriod) => `${after}${yearOf(period) > year ? ', projected' : isCountedBack(period, overview, data.corrections) ? ', counted back' : ''}`;
  const growthOf = ({ growth }: Invested) => `${wide ? 'Growth from now' : 'Growth'} ${kc(growth)}`;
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
  const own = range === 'custom';
  const choice = (
    <View style={styles.choice}>
      {/* The phone has room for only one of them. */}
      {(wide || !own) && (
        <View style={styles.ranges}>
          <RangePills label="Range" value={range} options={ranges} onChange={onRange} />
        </View>
      )}
      {own && <Custom {...page} />}
    </View>
  );
  const unit = byYear ? 'year' : 'month';
  const repeated = [...(taxed ? ['taxes'] : []), 'expenses', ...(investing ? ['investing'] : []), ...(saves ? ['savings'] : [])];
  const hint = hasProjection(periods, year)
    ? `Paler ${unit}s are a projection that repeats your regular ${inWords(['income', ...repeated])}.`
    : `Point at a ${unit} to see where it goes, click to keep it. Numbers are free money in thousands.`;
  const amounts = lowest && (
    <>
      <View style={styles.amount}>
        <Text color="inkMuted">{wide ? 'Lowest in this range' : 'Lowest'}</Text>
        <Text type="heading" color={lowest.freeMoney < 0 ? 'loss' : 'ink'} role="none">
          {kc(lowest.freeMoney)}
        </Text>
        {runsOut !== undefined && !wide ? (
          <Text type="small" color="loss" role="alert">
            Below 0 from {shortPeriod(runsOut, year)}
          </Text>
        ) : (
          <Text type="small" color="inkMuted">
            End of {wide ? periodName(lowest.period, year) : shortPeriod(lowest.period, year)}
          </Text>
        )}
      </View>
      {invests && (
        <View style={styles.amount}>
          <Text color="inkMuted">Total invested</Text>
          <Text type="heading" color={invested ? 'ink' : 'inkMuted'} role="none">
            {invested ? kc(invested.value) : '–'}
          </Text>
          <Text type="small" color="inkMuted">
            {invested ? growthOf(invested) : 'Not known'}
          </Text>
          <WideAs type="heading" texts={allInvested.map(({ value }) => kc(value))} />
          <WideAs type="small" texts={allInvested.map(growthOf)} />
        </View>
      )}
    </>
  );
  return (
    <Card tall={wide}>
      {period && lowest && (
        <View style={styles.top}>
          <View>
            <Text color="inkMuted">{titleOf(period)}</Text>
            <Amount type="amountHero" money={{ minor: period.freeMoney, currency: CURRENCY }} color={period.freeMoney < 0 ? 'loss' : 'profit'} />
            {/* One line on the phone too, also with "projected". */}
            <Text type={wide ? 'body' : 'small'} color="inkMuted">
              {aboutOf(period)}
            </Text>
            <WideAs type="amountHero" texts={periods.map(({ freeMoney }) => kc(freeMoney))} />
            <WideAs texts={periods.flatMap((one) => [titleOf(one), aboutOf(one)])} />
          </View>
          {wide ? amounts : <View style={styles.pair}>{amounts}</View>}
        </View>
      )}
      {period && (
        <>
          {wide && (
            <About byYear={byYear}>
              {runsOut === undefined ? (
                hint
              ) : (
                <Text type="small" color="loss" role="alert">
                  {`Your free money runs out in ${periodName(runsOut, year)}. Cut expenses or ${investing ? 'pause investing' : 'move some to a later month'}.`}
                </Text>
              )}
            </About>
          )}
          <Chart periods={periods} year={year} now={now} months={shown} shown={period.period} picked={chosen?.period} onPick={onPick} onPoint={onPoint} />
          {choice}
          {!wide && <PeriodUnderChart {...page} />}
        </>
      )}
      <Explanation {...page} />
      {page.correcting && <CorrectionForm {...page.correcting} />}
    </Card>
  );
}

/** What the chart shows, and how to read it. Always two lines, so that the chart stays in its place. */
function About({ byYear, children }: { byYear: boolean; children: ReactNode }) {
  return (
    <View>
      <Text type="small" strong role="heading" aria-level={2}>
        {byYear ? 'In and out each year' : 'In and out each month'}
      </Text>
      <Text type="small" color="inkSoft">
        {children}
      </Text>
    </View>
  );
}

/** The person's own months, beside the ranges on a wide screen and instead of them on the phone. */
function Custom({ custom, onCustom, onRangeBefore, year }: OverviewState) {
  const styles = useStyles();
  const { wide } = useTheme();
  const earliest = `${year - YEARS_BACK}-01`;
  const first = earliest < custom.from ? earliest : custom.from;
  const months = monthsBetween(first, `${year + YEARS_AHEAD}-12`);
  const options = (from: Month): Option<Month>[] => months.filter((month) => month >= from).map((month) => ({ value: month, label: `${shortName(month)} ${yearOf(month)}` }));
  const word = (text: string) => (
    <Text type={wide ? 'small' : 'body'} color="inkMuted" aria-hidden>
      {text}
    </Text>
  );
  return (
    <View role="group" aria-label="Your own months" style={styles.custom}>
      {wide && word('From')}
      <View style={styles.month}>
        {/* The range stays as long when it would end before it starts. */}
        <Select
          hideLabel
          label="From"
          value={custom.from}
          options={options(first)}
          onChange={(from) => onCustom({ from, ...(custom.to < from && { to: addMonths(from, 11) }) })}
        />
      </View>
      {word('to')}
      <View style={styles.month}>
        <Select hideLabel label="To" value={custom.to} options={options(custom.from)} onChange={(to) => onCustom({ to })} />
      </View>
      {!wide && <IconButton name="close" label="Back to the ranges" color="ink" hovered="inkSoft" onPress={onRangeBefore} />}
    </View>
  );
}

/** What is missing from free money. The same in every range. */
function Explanation({ overview: { problem }, data }: OverviewState) {
  const missing = notCounted(data);
  const taxed = isTaxed(data.uses);
  if (missing === undefined && problem === undefined && taxed) return null;
  return (
    <View>
      {missing !== undefined && (
        <Text type="small" role="status" color="inkSoft">
          {missing}
        </Text>
      )}
      <WithoutTaxes problem={problem} taxed={taxed} />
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
    <View style={styles.taxes}>
      <Text type="small" color="inkSoft" role={problem === undefined ? undefined : 'alert'} style={styles.note}>
        {problem ?? 'No taxes are taken off your income. Set them up if you’re a freelancer, or enter your pay before tax.'}
      </Text>
      <Button label={label} look="text" onPress={() => leave(() => router.navigate(to))} />
    </View>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  top: wide ? { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space[20] } : { gap: space[16] },
  pair: { flexDirection: 'row', gap: space[16] },
  amount: wide ? {} : { flex: 1 },
  /** As tall with a field as without one. */
  choice: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[16], minHeight: size.control },
  ranges: wide ? {} : { flex: 1 },
  custom: { flexGrow: 1, flexShrink: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space[8] },
  month: { flex: 1, maxWidth: wide ? 124 : undefined },
  note: { flexShrink: 1 },
  taxes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[12] },
}));
