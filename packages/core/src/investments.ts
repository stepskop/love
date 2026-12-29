import { addMonths, dayIn, monthsBetween, type IsoDate, type Month } from './months';
import type { Investing } from './plan';

/** All amounts here are in the smallest unit of the account's currency. Rates are yearly: 0.075 is 7.5%. */

/** Long-term growth of the S&P 500, to compare a plan with. Never used as a promise. */
export const LONG_TERM_GROWTH = { low: 0.075, high: 0.112 };
/** The design doesn't plan with more than this, even when the last 5 years were better. */
export const HIGHEST_PLANNED_RETURN = 0.2;

/** Payments are on a day that every month has. */
export const LAST_DAY = 28;

/** The invest plan: regular investing as the person typed it in, with or without a connected broker. One value, because its parts only make sense together. */
export interface AutoInvest {
  /** The one of the account, or the main one without an account. */
  currency: string;
  /** In the smallest unit. */
  monthly: number;
  /** From 1 to 28. */
  day: number;
  /** The first month with a payment. Without it, every month since the start of the plan has one. */
  from?: Month;
  /** Months with another amount. No two start in the same month. */
  overrides?: Override[];
  /** What was invested on a day, typed in because no broker was connected. It isn't used while one is. */
  invested?: { minor: number; on: IsoDate };
  goal: number;
  /** When the goal should be reached. */
  until: IsoDate;
  split: {
    name: string;
    /** Whole percents. All together are 100. */
    share: number;
    /** 0.125 is 12.5% a year, over the last 5 years. For a calculated one it is what it was when the plan was saved, for when there is nothing newer. */
    yearlyReturn: number;
    /** The one of Yahoo Finance, such as SXR8.DE. Its return is calculated, unless it is `typed`. */
    symbol?: string;
    typed?: boolean;
  }[];
}

/** Another amount instead of the usual one, in some months. */
export interface Override {
  from: Month;
  /** Included. Without it there is no end. */
  to?: Month;
  /** 0 is a pause. */
  monthly: number;
}

type Amounts = Pick<AutoInvest, 'monthly' | 'from' | 'overrides'>;

/** The one that counts in a month. If more of them have it, the one that starts later. */
export function overrideIn({ overrides = [] }: Pick<AutoInvest, 'overrides'>, month: Month): Override | undefined {
  return overrides.filter(({ from, to }) => from <= month && (to === undefined || month <= to)).reduce<Override | undefined>((last, one) => (last && last.from > one.from ? last : one), undefined);
}

/** What is invested in a month. An override also counts before the first month, because someone typed it in for exactly that time. */
export function investedMonthly(auto: Amounts, month: Month): number {
  return overrideIn(auto, month)?.monthly ?? (auto.from !== undefined && month < auto.from ? 0 : auto.monthly);
}

const DAY = 86_400_000;
const yearsBetween = (from: IsoDate, to: IsoDate) => (Date.parse(to) - Date.parse(from)) / DAY / 365.25;

/** The dates of monthly payments on `day` (1 to 28), after `today` and before `until`. */
export function paymentDates(day: number, today: IsoDate, until: IsoDate): IsoDate[] {
  const dates: IsoDate[] = [];
  for (let month = today.slice(0, 7); ; month = addMonths(month, 1)) {
    const date = dayIn(month, day);
    if (date >= until) return dates;
    if (date > today) dates.push(date);
  }
}

/** Each instrument's return weighted by its share, or undefined when the shares don't add up to 100. */
export function averageReturn(split: readonly { share: number; yearlyReturn: number }[]): number | undefined {
  if (split.reduce((sum, { share }) => sum + share, 0) !== 100) return undefined;
  const average = split.reduce((sum, { share, yearlyReturn }) => sum + share * yearlyReturn, 0) / 100;
  return Math.min(average, HIGHEST_PLANNED_RETURN);
}

export interface Payment {
  on: IsoDate;
  amount: number;
  /** The usual monthly amount, so it changes when that one does. */
  usual: boolean;
}

/** After `today` and before `until`. */
export function paymentsOf(auto: Amounts & Pick<AutoInvest, 'day'>, today: IsoDate, until: IsoDate): Payment[] {
  return paymentDates(auto.day, today, until).map((on) => {
    const month = on.slice(0, 7);
    return { on, amount: investedMonthly(auto, month), usual: !overrideIn(auto, month) && (auto.from === undefined || month >= auto.from) };
  });
}

export interface InvestmentPlan {
  /** Today's value. */
  value: number;
  /** From `paymentsOf`. */
  payments: readonly Payment[];
  today: IsoDate;
  /** The goal date. */
  until: IsoDate;
}

function growth({ value, payments, today, until }: InvestmentPlan, rate: number) {
  const grow = (from: IsoDate) => (1 + rate) ** yearsBetween(from, until);
  const usual = payments.filter((one) => one.usual);
  return {
    value: value * grow(today) + payments.reduce((sum, { on, amount }) => sum + amount * grow(on), 0),
    usual: usual.reduce((sum, { on, amount }) => sum + amount * grow(on), 0),
    /** What one unit in every usual payment becomes. */
    perUnit: usual.reduce((sum, { on }) => sum + grow(on), 0),
  };
}

export function projectedValue(plan: InvestmentPlan, rate: number): number {
  return Math.round(growth(plan, rate).value);
}

/** The usual amount that reaches the goal, with overrides as they are. 0 when it isn't needed, undefined when no usual payments are left. */
export function monthlyNeeded(plan: InvestmentPlan, goal: number, rate: number): number | undefined {
  const { value, usual, perUnit } = growth(plan, rate);
  const missing = goal - (value - usual);
  if (missing <= 0) return 0;
  // Rounded up, because one haléř less would miss the goal.
  return perUnit > 0 ? Math.ceil(missing / perUnit) : undefined;
}

export type GoalStatus = 'on_track' | 'close' | 'behind';

export function goalStatus(projected: number, goal: number): GoalStatus {
  if (projected >= goal) return 'on_track';
  return projected >= goal * 0.9 ? 'close' : 'behind';
}

export interface Projection {
  /** The average of the split. */
  rate: number;
  /** On the goal date, with the split's return. */
  value: number;
  /** Today's value and the payments, without any growth. */
  paid: number;
  /** With only the low long-term growth. */
  careful: number;
  status: GoalStatus;
  /** How much is missing, or left over. */
  difference: number;
  /** What to invest in every month without an override to reach the goal. Undefined when none are left. */
  needed: number | undefined;
  /** Whether an override changes any payment until the goal date. */
  overridden: boolean;
  /** The same numbers on the way, from today to the goal date. */
  points: { value: number; paid: number; low: number; high: number }[];
}

/** Enough for a smooth line. */
const STEPS = 60;

/** Undefined when the goal date has passed, or when the split isn't complete. */
export function projectionOf(auto: Omit<AutoInvest, 'currency'>, value: number, today: IsoDate): Projection | undefined {
  const { goal, until, split } = auto;
  const rate = averageReturn(split);
  if (rate === undefined || until <= today) return undefined;
  const plan: InvestmentPlan = { value, payments: paymentsOf(auto, today, until), today, until };
  const at = (date: IsoDate, growth: number) => projectedValue({ ...plan, payments: plan.payments.filter(({ on }) => on < date), until: date }, growth);
  const [from, to] = [Date.parse(today), Date.parse(until)];
  const dates = Array.from({ length: STEPS + 1 }, (_, i) => new Date(from + ((to - from) * i) / STEPS).toISOString().slice(0, 10));
  const reached = projectedValue(plan, rate);
  return {
    rate,
    value: reached,
    paid: projectedValue(plan, 0),
    careful: projectedValue(plan, LONG_TERM_GROWTH.low),
    status: goalStatus(reached, goal),
    difference: Math.abs(goal - reached),
    needed: monthlyNeeded(plan, goal, rate),
    overridden: plan.payments.some(({ on }) => overrideIn(auto, on.slice(0, 7))),
    points: dates.map((date) => ({ value: at(date, rate), paid: at(date, 0), low: at(date, LONG_TERM_GROWTH.low), high: at(date, LONG_TERM_GROWTH.high) })),
  };
}

/** What the investments are worth at the end of a month, and what of it was there today or paid in since. Undefined for months that have passed, and when there is no plan for the future. */
export function investedAt(auto: AutoInvest | undefined, value: number, today: IsoDate, month: Month): { value: number; paid: number } | undefined {
  const now = today.slice(0, 7);
  const rate = auto && averageReturn(auto.split);
  if (month < now || (month > now && rate === undefined)) return undefined;
  if (!auto || rate === undefined) return { value, paid: value };
  const until = `${addMonths(month, 1)}-01`;
  const payments = paymentsOf(auto, today, until < auto.until ? until : auto.until);
  const plan = { value, payments, today, until };
  return { value: projectedValue(plan, rate), paid: projectedValue(plan, 0) };
}

const dayAfter = (date: IsoDate): IsoDate => new Date(Date.parse(date) + DAY).toISOString().slice(0, 10);

/** What the typed amount should be worth today, if everything went as planned since. */
export function investedToday(auto: Omit<AutoInvest, 'currency' | 'goal'>, today: IsoDate): number {
  const { invested, until, split } = auto;
  if (!invested) return 0;
  const { minor, on } = invested;
  if (on >= today) return minor;
  const end = dayAfter(today);
  return projectedValue({ value: minor, payments: paymentsOf(auto, on, end < until ? end : until), today: on, until: today }, averageReturn(split) ?? 0);
}

/** The month of the last payment before the goal date. */
export const lastPaymentIn = ({ day, until }: Pick<AutoInvest, 'day' | 'until'>): Month => (Number(until.slice(8)) > day ? until.slice(0, 7) : addMonths(until.slice(0, 7), -1));

/** The invest plan as a part of the plan, with one item for each time that the amount stays the same. It ends at the goal date, like the projection. */
export function investingOf(auto: AutoInvest, from: Month): Investing[] {
  const parts: { minor: number; from: Month; to: Month }[] = [];
  for (const month of monthsBetween(from, lastPaymentIn(auto))) {
    const minor = investedMonthly(auto, month);
    const part = parts.at(-1);
    if (part?.minor === minor) part.to = month;
    else parts.push({ minor, from: month, to: month });
  }
  return parts
    .filter(({ minor }) => minor > 0)
    .map(({ minor, from, to }) => ({ id: `auto-${from}`, name: 'Invest plan', amount: { minor, currency: auto.currency }, schedule: { kind: 'repeat', every: 1, from, to } }));
}

export interface OverrideEffect {
  /** How many monthly amounts it changes, from `first` to the goal date. */
  payments: number;
  /** Positive when more free money is left. */
  freeMoney: number;
  /** How the projected value changes, and what it is. Undefined when there is no projection. */
  projected?: { change: number; value: number };
}

/** What one more override does. `first` is the first month that the plan counts, `value` is what the portfolio is worth today. */
export function effectOf(auto: AutoInvest, added: Override, first: Month, value: number, today: IsoDate): OverrideEffect {
  const next = { ...auto, overrides: [...(auto.overrides ?? []), added] };
  const months = monthsBetween(added.from > first ? added.from : first, lastPaymentIn(auto)).filter((month) => overrideIn(next, month) === added && investedMonthly(auto, month) !== added.monthly);
  const [before, after] = [projectionOf(auto, value, today), projectionOf(next, value, today)];
  return {
    payments: months.length,
    freeMoney: months.reduce((sum, month) => sum + investedMonthly(auto, month) - added.monthly, 0),
    ...(before && after && { projected: { change: after.value - before.value, value: after.value } }),
  };
}

export interface Flow {
  on: IsoDate;
  /** Positive when bought, negative when sold or paid out as a dividend. */
  amount: number;
}

/** The yearly rate at which real purchases would have grown to today's value (money-weighted, XIRR). */
export function yearlyRate(flows: readonly Flow[], value: number, today: IsoDate): number | undefined {
  const past = flows.filter((flow) => flow.on < today);
  if (!past.some((flow) => flow.amount > 0) || value < 0) return undefined;
  const gap = (rate: number) => past.reduce((sum, flow) => sum + flow.amount * (1 + rate) ** yearsBetween(flow.on, today), 0) - value;
  let low = -0.9999;
  let high = 100;
  if (gap(low) > 0 || gap(high) < 0) return undefined;
  for (let i = 0; i < 200; i++) {
    const middle = (low + high) / 2;
    if (gap(middle) > 0) high = middle;
    else low = middle;
  }
  return (low + high) / 2;
}
