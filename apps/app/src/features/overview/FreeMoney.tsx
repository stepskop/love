import { addMonths, formatMoney, monthsBetween, yearOf, type Month } from '@love/core';
import { View } from 'react-native';

import { Amount, Button, Card, makeStyles, Note, RangePills, Saved, Select, space, Text, useTheme, type Option, type Range } from '../../ui';
import { CURRENCY, monthName } from '../items/items';
import { Chart, EmptyChart, hasProjection } from './Chart';
import { isTaxed } from '../taxes/taxes';
import { afterWhat, endName, notCounted, periodName, spanName, type RangeName } from './overview';
import { PeriodUnderChart } from './Period';
import { StartForm } from './StartForm';
import type { OverviewState } from './useOverview';

/** How far a custom range can go. */
const YEARS_AHEAD = 30;

/** The main number, and the chart of the range. */
export function FreeMoney(page: OverviewState) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { overview, period, chosen, invested, year, now, start, range, onRange, onPick, onPoint, data, span } = page;
  const { periods, lowest, runsOut, byYear, shown } = overview;
  const investing = periods.some((one) => one.investing > 0);
  const ending = period && endName(period.period, year, shown);
  // On the phone the month or year is the title of the page.
  const end = wide || (byYear && ending !== period?.period) ? ending : byYear ? 'the year' : 'the month';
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
            <Text color="inkMuted" {...(wide && { role: 'heading', 'aria-level': 1 })}>
              Free money at the end of {end}
            </Text>
            <Amount type="amountHero" money={{ minor: period.freeMoney, currency: CURRENCY }} color={period.freeMoney < 0 ? 'loss' : 'profit'} />
            <Text color="inkMuted">
              {afterWhat(overview.problem === undefined && isTaxed(data.uses), investing)}
              {overview.problem !== undefined && ', before taxes'}
              {yearOf(period.period) > year && ', projected'}
            </Text>
          </View>
          <View>
            <Text color="inkMuted">{wide ? 'Lowest in this range' : 'Lowest'}</Text>
            <Text type="heading" color={lowest.freeMoney < 0 ? 'loss' : 'ink'} role="none">
              {formatMoney({ minor: lowest.freeMoney, currency: CURRENCY })}
            </Text>
            <Text type="small" color="inkMuted">
              End of {periodName(lowest.period, year)}
            </Text>
          </View>
          {invested && (
            <View>
              <Text color="inkMuted">Total invested</Text>
              <Text type="heading" role="none">
                {formatMoney({ minor: invested.value, currency: CURRENCY })}
              </Text>
              <Text type="small" color="inkMuted">
                Growth from now {formatMoney({ minor: invested.growth, currency: CURRENCY })}
              </Text>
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
              <Text color="inkMuted" {...(wide && { role: 'heading', 'aria-level': 1 })}>
                Free money
              </Text>
              <Text type="amountHero" color="inkMuted" aria-hidden>
                –
              </Text>
              {/* On the phone, the months are the title of the page. */}
              <Text color="inkMuted">{wide ? spanName(span) : 'Before your plan starts'}</Text>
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

function Explanation({ overview: { periods, byYear }, data, start, year, editing, saved, saveStart, close, onEdit }: OverviewState) {
  const styles = useStyles();
  const { wide } = useTheme();
  const missing = notCounted(data);
  const starts = `starts from ${formatMoney({ minor: start.minor, currency: CURRENCY })} on 1 ${monthName(start.month)}.`;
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
      {editing?.what === 'start' && <StartForm start={start} year={year} onSave={saveStart} onClose={close} />}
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
  change: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[16] },
}));
