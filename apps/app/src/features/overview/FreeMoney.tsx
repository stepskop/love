import { addMonths, formatMoney, monthsBetween, yearOf, type Month } from '@love/core';
import { View } from 'react-native';

import { Amount, Button, Card, FilterPills, makeStyles, Note, Saved, Select, space, Text, useTheme, type Option } from '../../ui';
import { CURRENCY, monthName } from '../items/items';
import { Chart, hasProjection } from './Chart';
import { isTaxed } from '../taxes/taxes';
import { periodName, type RangeName } from './overview';
import { PeriodUnderChart } from './Period';
import { StartForm } from './StartForm';
import type { OverviewState } from './useOverview';

/** How far a custom range can go. */
const YEARS_AHEAD = 30;

/** The main number, and the chart of the range. */
export function FreeMoney(page: OverviewState) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { overview, period, chosen, year, range, onRange, onPick, onPoint, data } = page;
  const { periods, lowest, runsOut, byYear } = overview;
  const ranges: Option<RangeName>[] = [
    { value: '6', label: '6 months' },
    { value: 'year', label: String(year) },
    { value: '3', label: '3 years' },
    { value: '5', label: '5 years' },
    { value: '10', label: '10 years' },
    { value: 'custom', label: 'Custom' },
  ];
  return (
    <Card tall={wide}>
      {period && lowest && (
        <View style={styles.top}>
          <View>
            {/* On the phone the month or year is the title of the page. */}
            <Text color="inkMuted" {...(wide && { role: 'heading', 'aria-level': 1 })}>
              Free money at the end of {wide ? periodName(period.period, year) : byYear ? 'the year' : 'the month'}
            </Text>
            <Amount type="amountHero" money={{ minor: period.freeMoney, currency: CURRENCY }} color={period.freeMoney < 0 ? 'loss' : 'profit'} />
            <Text color="inkMuted">
              {overview.problem !== undefined ? 'After spending, before taxes' : isTaxed(data.uses) ? 'After taxes and spending' : 'After spending'}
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
        </View>
      )}
      {runsOut !== undefined && <Note>{`Your free money runs out in ${periodName(runsOut, year)}. Cut spending, or move some of it to a later month.`}</Note>}
      <FilterPills label="Range" value={range} options={ranges} onChange={onRange} />
      {range === 'custom' && <Custom {...page} />}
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
          <Chart periods={periods} year={year} shown={period.period} picked={chosen?.period} onPick={onPick} onPoint={onPoint} />
          {!wide && <PeriodUnderChart {...page} />}
        </>
      ) : (
        <Text color="inkSoft">Your plan starts after these months. Choose later ones.</Text>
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

function Explanation({ overview: { periods, byYear }, start, year, editing, saved, saveStart, close, onEdit }: OverviewState) {
  const styles = useStyles();
  const { wide } = useTheme();
  const starts = `starts from ${formatMoney({ minor: start.minor, currency: CURRENCY })} on 1 ${monthName(start.month)}.`;
  return (
    <View style={styles.explanation}>
      <Text type="small" color="inkMuted" style={styles.note}>
        {wide ? `The number under each ${byYear ? 'year' : 'month'} is your free money at its end, in thousands of Kč. It ${starts}` : `Free money ${starts}`}
        {hasProjection(periods, year) && ` After ${year}, this is a projection that repeats your regular income, taxes and spending.`}
      </Text>
      {editing?.what === 'start' ? (
        <StartFormSpace>
          <StartForm start={start} year={year} onSave={saveStart} onClose={close} />
        </StartFormSpace>
      ) : (
        <View style={styles.change}>
          <Button label="Edit" fullLabel="Edit what you start with" look="text" onPress={() => onEdit({ what: 'start' })} />
          {saved === 'start' && <Saved />}
        </View>
      )}
    </View>
  );
}

function StartFormSpace({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  return <View style={styles.form}>{children}</View>;
}

const useStyles = makeStyles(({ wide }) => ({
  top: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space[20] },
  about: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[20], rowGap: space[4] },
  custom: { flexDirection: 'row', gap: space[12], maxWidth: wide ? 400 : undefined },
  month: { flex: 1 },
  explanation: { flexDirection: wide ? 'row' : 'column', flexWrap: 'wrap', alignItems: wide ? 'center' : 'stretch', columnGap: space[12] },
  note: { flexShrink: 1 },
  form: { width: '100%', marginTop: space[20] },
  change: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[16] },
}));
