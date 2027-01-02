import { symbolOf, type Holding, type Portfolio } from '@love/connections';
import { formatAmount, investedToday, isDate, LAST_DAY, parseMoney, roundHalfAway, SETTINGS_ID, type AutoInvest, type IsoDate, type Money, type Month, type Projection } from '@love/core';

import type { Store } from '../../data/store';
import type { ColorName } from '../../ui/colors';
import { CURRENCY, monthName, nameOf } from '../items/items';
import { toCorrections, type PlanData } from '../plan/plan';
import { returnText } from './returns';

/** Shown without cents, which don't matter in a portfolio. */
export const inWhole = (minor: number, currency: string): Money => ({ minor: roundHalfAway(minor / 100) * 100, currency });

export const gainColor = (gain: number): ColorName => (gain < 0 ? 'loss' : gain > 0 ? 'profit' : 'inkMuted');

/** "26.6%". Undefined when there is nothing to compare with. */
export function percentOf(part: number, whole: number): string | undefined {
  if (whole <= 0) return undefined;
  const percent = Math.abs((part / whole) * 100).toFixed(1);
  return `${part < 0 && percent !== '0.0' ? '−' : ''}${percent}%`;
}

/** What a portfolio is worth in the currency of a plan. Undefined without a rate for it. */
export function worthIn({ value, currency, rate }: Pick<Portfolio, 'value' | 'currency' | 'rate'>, wanted: string): number | undefined {
  if (currency === wanted) return value;
  return rate?.currency === currency && wanted === CURRENCY ? roundHalfAway(value * rate.perUnit) : undefined;
}

/** A projection isn't exact, so it is shown in thousands. */
export const inThousands = (minor: number, currency: string): Money => ({ minor: roundHalfAway(minor / 1000_00) * 1000_00, currency });

/** Rounded up to a number that someone would really set, because less would miss the goal. */
export const roundedUp = (minor: number, currency: string): Money => {
  const step = currency === 'CZK' ? 100_00 : 10_00;
  return { minor: Math.ceil(minor / step) * step, currency };
};

export interface Slice extends Holding {
  color: ColorName;
  /** "59.2%" */
  share: string;
}

const COLORS: ColorName[] = ['chartIncome', 'chartSecond', 'chartThird'];
const OTHERS: ColorName = 'buttonQuiet';

/** Every holding with its color. The three largest have their own, and the others share one. */
export function slicesOf({ holdings }: Pick<Portfolio, 'holdings'>): Slice[] {
  const all = holdings.reduce((sum, { value }) => sum + value, 0);
  return holdings.map((holding, i) => ({ ...holding, color: COLORS[i] ?? OTHERS, share: percentOf(holding.value, all) ?? '0.0%' }));
}

/** For the bar: the others are one part. */
export function partsOf(slices: Slice[]) {
  const own = slices.slice(0, COLORS.length);
  const others = slices.slice(COLORS.length).reduce((sum, { value }) => sum + value, 0);
  const all = own.reduce((sum, { value }) => sum + value, others);
  return [
    ...own.map(({ name, value, color, share }) => ({ name: `${name} ${share}`, share: value, color })),
    ...(others > 0 ? [{ name: `Others ${percentOf(others, all)}`, share: others, color: OTHERS }] : []),
  ];
}

export async function readAutoInvest(store: Store): Promise<{ plan?: AutoInvest } & Pick<PlanData, 'start' | 'corrections'>> {
  const [all, corrections] = await Promise.all([store.list('settings'), store.list('correction')]);
  const settings = all.find(({ id }) => id === SETTINGS_ID);
  return { ...(settings?.autoInvest && { plan: settings.autoInvest }), ...(settings?.start && { start: settings.start }), corrections: toCorrections(corrections) };
}

/** "8 April 2038" */
export const dateName = (date: IsoDate) => `${Number(date.slice(8))} ${monthName(date.slice(0, 7))}`;
/** "April 2038" */
export const monthOfDate = (date: IsoDate) => `${nameOf(date.slice(0, 7))} ${date.slice(0, 4)}`;
/** 0.125 is "12.5%". */
export const rateText = (rate: number) => `${numberText(rate)}%`;
const numberText = (rate: number) => (rate * 100).toFixed(1).replace('-', '−');

/** What is typed in the form. Text stays text until it is saved. */
export interface AutoInvestDraft {
  /** What is invested today. Missing when it comes from Trading 212. */
  invested?: string;
  monthly: string;
  day: string;
  /** The first month. */
  from: Month;
  goal: string;
  /** "2038-04-08", or empty. */
  until: string;
  split: {
    name: string;
    share: string;
    yearlyReturn: string;
    /** Of Yahoo Finance. Without it, the instrument is only a name. */
    symbol?: string;
    /** Instead of the calculated return. */
    typed?: boolean;
  }[];
}

export interface AutoInvestProblems {
  invested?: string;
  monthly?: string;
  day?: string;
  from?: string;
  goal?: string;
  until?: string;
  /** In the order of the split. */
  split: { name?: string; share?: string; yearlyReturn?: string }[];
  total?: string;
}

const EMPTY_LINE = { name: '', share: '', yearlyReturn: '' };
/** How many holdings a new plan starts with. */
const SUGGESTED = 3;
/** Where the calendar of the goal date opens. */
const USUAL_YEARS = 10;
export const usualUntil = (today: IsoDate): IsoDate => `${Number(today.slice(0, 4)) + USUAL_YEARS}-12-31`;
/** Later than this is a typing mistake. */
const LATEST_YEARS = 60;

/**
 * A new one starts now, with the names of the largest holdings. How they are split has to be typed in,
 * because Trading 212 doesn't say. Without a portfolio, what is invested already is typed in too. `first` is the first month that free money is counted from, which is
 * also what an older plan without a first month starts from.
 */
export function toAutoInvestDraft(plan: AutoInvest | undefined, portfolio: Pick<Portfolio, 'holdings'> | undefined, first: Month, today: IsoDate): AutoInvestDraft {
  const holdings = portfolio?.holdings ?? [];
  if (!plan) {
    const names = holdings.slice(0, SUGGESTED).map(({ id, name }) => ({ ...EMPTY_LINE, name, ...withSymbol(symbolOf(id)) }));
    const now = today.slice(0, 7);
    return { ...(!portfolio && { invested: '' }), monthly: '', day: '', from: now > first ? now : first, goal: '', until: '', split: names.length > 0 ? names : [EMPTY_LINE] };
  }
  const { currency, monthly, day, from = first, goal, until, split } = plan;
  const already = inWhole(investedToday(plan, today), currency);
  return {
    ...(!portfolio && { invested: already.minor === 0 ? '' : formatAmount(already) }),
    monthly: formatAmount({ minor: monthly, currency }),
    day: String(day),
    from,
    goal: formatAmount({ minor: goal, currency }),
    until,
    split: split.map(({ name, share, yearlyReturn, symbol, typed }) => {
      // Plans from before returns were calculated have only names.
      const held = symbol ?? symbolOf(holdings.find((one) => one.name === name)?.id ?? '');
      return { name, share: String(share), yearlyReturn: returnText(yearlyReturn), ...withSymbol(held), ...((typed || (held !== undefined && symbol === undefined)) && { typed: true }) };
    }),
  };
}

const withSymbol = (symbol: string | undefined) => (symbol === undefined ? {} : { symbol });

/** One more instrument, with what is left of the 100%. A found one takes the place of a line where nothing is typed. */
export function addLine(split: AutoInvestDraft['split'], picked: { name?: string; symbol?: string } = {}): AutoInvestDraft['split'] {
  const left = 100 - totalOf(split);
  const others = picked.name === undefined ? split : split.filter(({ name, share, yearlyReturn }) => (name + share + yearlyReturn).trim() !== '');
  return [...others, { ...EMPTY_LINE, ...picked, share: left > 0 && left < 100 ? String(left) : '' }];
}

export const totalOf = (split: AutoInvestDraft['split']) => split.reduce((sum, { share }) => sum + (readWhole(share) ?? 0), 0);

const readWhole = (text: string) => (/^\s*\d{1,3}\s*$/.test(text) ? Number(text) : undefined);

function readReturn(text: string): number | undefined {
  const match = /^([-−]?)(\d{1,3}(?:[.,]\d{1,2})?)%?$/.exec(text.replace(/\s/g, ''));
  const rate = match ? (Number(match[2]!.replace(',', '.')) / 100) * (match[1] ? -1 : 1) : undefined;
  // It can't lose more than everything.
  return rate !== undefined && rate > -1 ? rate : undefined;
}

/** What to save, or what is wrong. */
export function toAutoInvest(draft: AutoInvestDraft, currency: string, today: IsoDate): { plan?: AutoInvest; problems: AutoInvestProblems } {
  const monthly = parseMoney(draft.monthly, currency)?.minor;
  // Nothing typed is nothing invested.
  const invested = draft.invested === undefined || draft.invested.trim() === '' ? 0 : parseMoney(draft.invested, currency)?.minor;
  const goal = parseMoney(draft.goal, currency)?.minor;
  const day = readWhole(draft.day);
  const until = isDate(draft.until) ? draft.until : undefined;
  const split = draft.split.map(({ name, share, yearlyReturn, symbol, typed }) => ({ name: name.trim(), share: readWhole(share), yearlyReturn: readReturn(yearlyReturn), ...withSymbol(symbol), ...(symbol !== undefined && typed && { typed }) }));
  const total = totalOf(draft.split);
  const latest = Number(today.slice(0, 4)) + LATEST_YEARS;
  const problems: AutoInvestProblems = {
    ...((invested === undefined || invested < 0) && { invested: 'Enter an amount, such as 50 000, or leave it empty' }),
    ...((monthly === undefined || monthly < 0) && { monthly: 'Enter an amount, such as 200' }),
    ...((goal === undefined || goal <= 0) && { goal: 'Enter an amount, such as 100 000' }),
    ...((day === undefined || day < 1 || day > LAST_DAY) && { day: `Enter a day from 1 to ${LAST_DAY}` }),
    ...(until === undefined
      ? { until: 'Pick a date' }
      : until <= today
        ? { until: 'Pick a date in the future' }
        : Number(until.slice(0, 4)) > latest && { until: `Pick a date before ${latest + 1}` }),
    ...(until !== undefined && draft.from > until.slice(0, 7) && { from: 'Pick a month before the goal date' }),
    split: split.map(({ name, share, yearlyReturn }) => ({
      ...(!name && { name: 'Enter a name' }),
      ...((share === undefined || share < 1 || share > 100) && { share: '1 to 100' }),
      ...(yearlyReturn === undefined && { yearlyReturn: 'Such as 8.5' }),
    })),
    ...(total !== 100 && { total: `The split is ${total}% in total. It has to be 100%.` }),
  };
  const { split: lines, ...others } = problems;
  if (Object.keys(others).length > 0 || lines.some((line) => Object.keys(line).length > 0)) return { problems };
  return { plan: { currency, monthly: monthly!, day: day!, from: draft.from, ...(draft.invested !== undefined && { invested: { minor: invested!, on: today } }), goal: goal!, until: until!, split: split as AutoInvest['split'] }, problems };
}

/** How far the projection is from the goal. */
export function statusText({ status, difference }: Projection, currency: string, format: (money: Money) => string): { text: string; color: ColorName } {
  // Never "€0 short".
  const missing = format(difference < 1000_00 ? inWhole(difference, currency) : inThousands(difference, currency));
  if (status === 'on_track') return { text: 'On track', color: 'profit' };
  return status === 'close' ? { text: `Close, ${missing} short`, color: 'ink' } : { text: `Behind by ${missing}`, color: 'loss' };
}
