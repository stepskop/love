import type { Portfolio } from '@love/connections';
import {
  addMonths, amountIn, calculatePlan, formatAmount, formatMoney, groupByYear, happensIn, incomePayments, investedAt, isOneTime, lastPaymentIn, lowestPoint, overrideIn, roundHalfAway, monthsBetween, yearOf,
  type AutoInvest, type IsoDate, type Month, type PlanPeriod, type SpendingItem,
} from '@love/core';

import { CURRENCY, inThousands, monthName, nameOf, shortName } from '../items/items';
import { attempt, canCount, knownFrom, toFullPlan, type PlanData } from '../plan/plan';

type Data = Omit<PlanData, 'unreadable'>;

/** "back" and the ones with months count from now, one back and the others ahead. */
export type RangeName = 'back' | 'year' | '+6' | '+12' | '+60' | '+120' | 'custom';
/** Both included. */
export interface Span {
  from: Month;
  to: Month;
}

/** Longer ranges are shown by year. */
const MOST_MONTHS = 18;

/** The current month is in every range. In December, what is ahead starts with the planned year. */
export function spanOf(range: Exclude<RangeName, 'custom'>, year: number, now: Month): Span {
  const first = `${year}-01`;
  if (range === 'back') return { from: addMonths(now, -11), to: now };
  if (range === 'year') return { from: first, to: `${year}-12` };
  const from = now > first ? now : first;
  return { from, to: addMonths(from, Number(range) - 1) };
}

export interface Overview {
  /** Months, or years in a long range. */
  periods: PlanPeriod[];
  byYear: boolean;
  /** The first and the last month that are shown. */
  shown: Span | undefined;
  /** Always a month, because a year can have a lower point than its end. */
  lowest: PlanPeriod | undefined;
  /** Free money is known at the end of this month. The ones before it are counted back. */
  known: Month;
  /** The first month that ends below zero, without the ones that are counted back. */
  runsOut: Month | undefined;
  /** The later year that everything postponed from this range goes to, if it is the same for all. */
  postponedTo: number | undefined;
  /** Why taxes aren't counted. */
  problem?: string;
}

export function overviewOf(data: Data, { from, to }: Span, year: number): Overview {
  const known = knownFrom(data, year);
  const calculate = (one: Data): Overview => {
    const plan = toFullPlan(one, year, from);
    const { months } = calculatePlan(plan, to);
    const byYear = months.length > MOST_MONTHS;
    const moved = new Set(
      incomePayments(plan.streams, plan.postponements, from, to).flatMap(({ plannedFor, paidIn }) => (plannedFor === paidIn ? [] : yearOf(paidIn))),
    );
    return {
      periods: byYear ? groupByYear(months) : months,
      byYear,
      shown: months.length > 0 ? { from: months[0]!.period, to: months.at(-1)!.period } : undefined,
      known,
      lowest: lowestPoint(months),
      runsOut: months.find(({ period, freeMoney }) => period > known && freeMoney < 0)?.period,
      postponedTo: moved.size === 1 && [...moved][0]! > yearOf(from) ? [...moved][0] : undefined,
    };
  };
  const { result, problem } = attempt(() => calculate(data));
  return result ?? { ...calculate({ ...data, uses: [] }), problem };
}

/** Whether a month or a year is before free money is known, so that it is counted back. Not when the person set it themselves. */
export const isCountedBack = (period: string, { known }: Pick<Overview, 'known'>, corrections: Data['corrections'] = []): boolean =>
  (isYear(period) ? `${period}-12` : period) <= known && !corrections.some(({ month, amount }) => month === period && 'set' in amount);

/** The one that was picked, else the current one, else the first. */
export function chosenPeriod(periods: readonly PlanPeriod[], picked: string | undefined, now: Month): PlanPeriod | undefined {
  return periods.find(({ period }) => period === picked) ?? periods.find(({ period }) => now.startsWith(period)) ?? periods[0];
}

const isYear = (period: string) => period.length === 4;

/** The months of a year that are in the range, or undefined for all of them. */
function partOfYear(period: string, shown: Span | undefined): Span | undefined {
  if (!shown || !isYear(period)) return undefined;
  const [first, last] = [`${period}-01`, `${period}-12`];
  const part = { from: shown.from > first ? shown.from : first, to: shown.to < last ? shown.to : last };
  return part.from === first && part.to === last ? undefined : part;
}

/** "January", "January 2028" outside the planned year, "2028", or "Sep to Dec 2027" when the range has only a part of it. */
export function periodName(period: string, year: number, shown?: Span): string {
  const part = partOfYear(period, shown);
  if (part) return part.from === part.to ? monthName(part.from) : `${shortName(part.from)} to ${shortName(part.to)} ${period}`;
  if (isYear(period)) return period;
  return yearOf(period) === year ? nameOf(period) : monthName(period);
}

/** When a period ends: "2028", or "August 2032" when the range has no more of that year. */
export function endName(period: string, year: number, shown?: Span): string {
  const part = partOfYear(period, shown);
  return part && !part.to.endsWith('-12') ? monthName(part.to) : periodName(period, year);
}

/** "Sep" in the planned year, "Sep 2028" in another one. */
export const shortPeriod = (month: Month, year: number) => `${shortName(month)}${yearOf(month) === year ? '' : ` ${yearOf(month)}`}`;

/** "Jan to Dec 2026", or "Sep 2026 to Aug 2027" */
export function spanName({ from, to }: Span): string {
  const last = `${shortName(to)} ${yearOf(to)}`;
  if (from === to) return monthName(from);
  return yearOf(from) === yearOf(to) ? `${shortName(from)} to ${last}` : `${shortName(from)} ${yearOf(from)} to ${last}`;
}

/** Under a column of the chart: "72", "−3" or "1 394" */
export const inWholeThousands = (minor: number) => inThousands(Math.round(minor / 100_000) * 100_000).replace(/\B(?=(\d{3})+$)/g, '\u00a0');

/** What a color in the chart stands for. */
export type Bar = 'chartIncome' | 'stripes' | 'dashed' | 'chartSpending' | 'chartOnce' | 'chartInvesting' | 'chartSavings' | 'ink';

/** Above the line of the chart, from the top. */
export const IN: [Bar, (period: PlanPeriod) => number][] = [
  ['ink', ({ correction }) => Math.max(0, correction)],
  // Taken out, so that it is there to spend.
  ['chartSavings', ({ savings }) => Math.max(0, 0 - savings)],
  ['dashed', ({ postponed }) => postponed],
  ['stripes', ({ invoiceOnly }) => invoiceOnly],
  ['chartIncome', ({ toBank }) => toBank],
];
/** Below the line, from the top. */
export const OUT: [Bar, (period: PlanPeriod) => number][] = [
  ['chartSpending', ({ taxes, regularSpending }) => taxes + regularSpending],
  ['chartOnce', ({ oneTimeSpending }) => oneTimeSpending],
  ['chartInvesting', ({ investing }) => investing],
  ['chartSavings', ({ savings }) => Math.max(0, savings)],
  ['ink', ({ correction }) => Math.max(0, 0 - correction)],
];

/** What a color of the chart has in a month or a year. Never below zero, except for what reaches the bank, savings and a correction. */
export const sizeOf = (bar: Bar, period: PlanPeriod): number => (bar === 'ink' ? period.correction : bar === 'chartSavings' ? period.savings : [...IN, ...OUT].find(([one]) => one === bar)![1](period));

export interface Invested {
  value: number;
  growth: number;
}

/** What all investments are worth at the end of a month or a year, in the main currency. Undefined when it isn't known. */
export function investedIn(data: Pick<Data, 'autoInvest' | 'rates'>, portfolio: Pick<Portfolio, 'value' | 'currency'> | undefined, period: string, shown: Span | undefined, today: IsoDate): Invested | undefined {
  if (!portfolio) return undefined;
  const { currency, value } = portfolio;
  const rate = currency === CURRENCY ? 1 : data.rates?.[currency];
  if (rate === undefined) return undefined;
  const end = isYear(period) ? `${period}-12` : period;
  const month = shown && shown.to < end ? shown.to : end;
  const invested = investedAt(data.autoInvest?.currency === currency ? data.autoInvest : undefined, value, today, month);
  if (!invested) return undefined;
  const main = (minor: number) => roundHalfAway((minor * rate) / 100) * 100;
  return { value: main(invested.value), growth: main(invested.value - invested.paid) };
}

/** "After taxes, expenses, investing and savings" */
export function afterWhat(taxed: boolean, investing: boolean, savings = false): string {
  return `After ${inWords([...(taxed ? ['taxes'] : []), 'expenses', ...(investing ? ['investing'] : []), ...(savings ? ['savings'] : [])])}`;
}

/** "taxes, expenses and investing" */
export const inWords = (all: readonly string[]) => (all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0]!);

/** What to say when investing is missing from free money. */
export function notCounted(data: Pick<Data, 'autoInvest' | 'rates'>): string | undefined {
  if (!data.autoInvest || canCount(data)) return undefined;
  const { monthly, currency } = data.autoInvest;
  return `${formatMoney({ minor: monthly, currency })} of investing every month isn’t counted, because the exchange rate isn’t known. Connect Trading 212, or refresh Investments.`;
}

export interface Line {
  bar: Bar;
  name: string;
  detail: string;
  minor: number;
  /** Not money that comes or goes. */
  aside?: boolean;
  /** An override of AutoInvest changes it, and can be edited in Investments. */
  overridden?: boolean;
  /** The button of a correction. A year has none, because a correction is for one month. */
  correct?: 'Set' | 'Edit';
}

/** The colors that the person's data can have. They don't depend on the range, so that the list is as tall in every one. */
export function usedBars(data: Pick<Data, 'streams' | 'postponements' | 'autoInvest' | 'savings' | 'rates'>): Bar[] {
  const used: Record<Bar, boolean> = {
    dashed: data.postponements.length > 0,
    stripes: data.streams.some(({ items }) => items.some(({ reachesBank }) => !reachesBank)),
    chartIncome: true,
    chartSpending: true,
    chartOnce: true,
    chartInvesting: data.autoInvest !== undefined && canCount(data),
    chartSavings: data.savings !== undefined,
    ink: true,
  };
  // Savings and a correction can be above or below the line, and are the last ones in the list.
  const inList = [...IN.filter(([bar]) => bar !== 'chartSavings'), ...OUT].map(([bar]) => bar).filter((bar) => bar !== 'ink');
  return [...inList.filter((bar) => used[bar]), 'ink'];
}

/** Why a month or a year has the investing that it has. `shown` are the months of the range. */
export function describeInvesting(auto: AutoInvest | undefined, period: string, shown: Span): Pick<Line, 'detail' | 'overridden'> {
  const usual = { detail: 'Sent to your investments' };
  if (!auto) return usual;
  const { from, to } = partOfYear(period, shown) ?? (isYear(period) ? { from: `${period}-01`, to: `${period}-12` } : { from: period, to: period });
  const last = lastPaymentIn(auto);
  const months = monthsBetween(from, to < last ? to : last).filter((month) => overrideIn(auto, month));
  if (months.length === 0) return auto.from !== undefined && to < auto.from ? { detail: `Starts in ${monthName(auto.from)}` } : usual;
  const money = (minor: number) => formatMoney({ minor, currency: auto.currency });
  const { monthly } = overrideIn(auto, months[0]!)!;
  if (isYear(period)) return { detail: months.length === 1 ? 'An override in 1 month' : `Overrides in ${months.length} months`, overridden: true };
  return { detail: monthly === 0 ? 'Paused by an override' : `${money(monthly)} instead of ${money(auto.monthly)}`, overridden: true };
}

/**
 * Where the money of a month or a year goes, in the order of the chart, so that the list also
 * explains its colors. `bars` are from `usedBars`, `invested` from `describeInvesting`, and `corrected` from `describeCorrected`.
 */
export function linesOf(
  { postponedTo }: Pick<Overview, 'postponedTo'>,
  period: PlanPeriod,
  taxed: boolean,
  bars: readonly Bar[],
  invested: Pick<Line, 'detail' | 'overridden'> = { detail: 'Sent to your investments' },
  corrected: Pick<Line, 'detail' | 'correct'> = { detail: 'None yet' },
): Line[] {
  const { postponed, invoiceOnly, toBank, withheld, taxes, regularSpending, oneTimeSpending, investing, savings, correction } = period;
  // The amount of the line has the currency, and this has to fit in one line.
  const plain = (minor: number) => formatAmount({ minor, currency: CURRENCY });
  // "0 - x", because "-x" would show nothing as −0.
  const lines: Record<Bar, Omit<Line, 'bar'>> = {
    dashed: {
      name: postponedTo === undefined ? 'Postponed' : `Postponed to ${postponedTo}`,
      detail: postponedTo === yearOf(period.period) + 1 ? 'Moved to next year' : 'Moved to a later month',
      minor: postponed,
      aside: true,
    },
    stripes: { name: 'On the invoice only', detail: 'Billed, but never reaches you', minor: invoiceOnly, aside: true },
    chartIncome: {
      name: 'Reaches your bank',
      detail: withheld === 0 ? 'Paid by your clients or employer' : `Your employer takes ${plain(withheld)} of taxes`,
      minor: toBank,
    },
    chartSpending: taxed
      ? { name: 'Taxes and regular expenses', detail: `Taxes ${plain(taxes)}, regular ${plain(regularSpending)}`, minor: 0 - taxes - regularSpending }
      : { name: 'Regular expenses', detail: 'Repeat, such as rent', minor: 0 - regularSpending },
    chartOnce: { name: 'One-time expenses', detail: 'Paid once, or until a month', minor: 0 - oneTimeSpending },
    chartInvesting: { name: 'Investing', ...invested, minor: 0 - investing },
    chartSavings: { name: 'Savings', detail: savings < 0 ? 'Taken out of savings' : 'Put into savings', minor: 0 - savings },
    ink: { name: 'Correction', ...corrected, minor: correction },
  };
  return bars.map((bar) => ({ bar, ...lines[bar] }));
}

/** Whether a line is in the list of this month or year: what the chart has, an override with its button, and always the correction. */
export const isShown = ({ bar, minor, overridden }: Pick<Line, 'bar' | 'minor' | 'overridden'>): boolean => minor !== 0 || overridden === true || bar === 'ink';

/** A one-time expense in a month or a year. */
export interface Once {
  item: SpendingItem;
  /** In which months it is paid there. */
  months: Month[];
  minor: number;
}

/** One-time expenses of a month or a year, the biggest first, only in the months that are shown. */
export function onceIn(spending: readonly SpendingItem[], period: string, { from, to }: Span): Once[] {
  const [first, last] = isYear(period) ? [`${period}-01`, `${period}-12`] : [period, period];
  const shown = monthsBetween(first < from ? from : first, last > to ? to : last);
  return spending
    .filter(isOneTime)
    .map((item) => {
      const months = shown.filter((month) => happensIn(item.schedule, month));
      return { item, months, minor: months.reduce((sum, month) => sum + amountIn(item.amount, month), 0) };
    })
    .filter(({ months }) => months.length > 0)
    .sort((a, b) => b.minor - a.minor || (a.months[0]! < b.months[0]! ? -1 : 1));
}

/** "April", "Apr to Jul" or "Apr, Oct" */
export function describeMonths(months: readonly Month[]): string {
  const [first, last] = [months[0]!, months.at(-1)!];
  if (months.length === 1) return nameOf(first);
  return monthsBetween(first, last).length === months.length ? `${shortName(first)} to ${shortName(last)}` : months.map(shortName).join(', ');
}

/**
 * How much of what is left the one-time expenses take. Left is what comes in without taxes, regular
 * expenses, investing and savings. `share` is for the bar, and is over 1 when they take more than that.
 */
export function describeOnce({ period, added, oneTimeSpending: total }: Pick<PlanPeriod, 'period' | 'added' | 'oneTimeSpending'>, short = false): { share: number; text: string } {
  const left = added + total;
  const money = (minor: number) => formatMoney({ minor, currency: CURRENCY });
  // The phone has room for one line, and its page is about one month anyway.
  const when = short ? '' : ` this ${isYear(period) ? 'year' : 'month'}`;
  if (left <= 0) return { share: total > 0 ? 2 : 0, text: `Nothing is left${when}${total > 0 ? ', so free money covers it' : ''}.` };
  if (total === 0) return { share: 0, text: `${money(left)} is left${when}.` };
  const text = total > left ? `${money(total - left)} more than the ${money(left)} left${when}.` : `Takes ${formatAmount({ minor: total, currency: CURRENCY })} of the ${money(left)} left${when}.`;
  return { share: total / left, text };
}

/** "in July", or "from Sep to Dec 2027". `short` is "in Jul". */
export function inPeriod(period: string, year: number, shown: Span | undefined, short = false): string {
  const name = short && !isYear(period) ? shortPeriod(period, year) : periodName(period, year, shown);
  return `${partOfYear(period, shown) && name.includes(' to ') ? 'from' : 'in'} ${name}`;
}
