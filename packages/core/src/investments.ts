import { addMonths, dayIn, type IsoDate, type Month } from './months';
import type { Investing } from './plan';

/** All amounts here are in the smallest unit of the account's currency. Rates are yearly: 0.075 is 7.5%. */

/** Long-term growth of the S&P 500, to compare a plan with. Never used as a promise. */
export const LONG_TERM_GROWTH = { low: 0.075, high: 0.112 };
/** The design doesn't plan with more than this, even when the last 5 years were better. */
export const HIGHEST_PLANNED_RETURN = 0.2;

/** Payments are on a day that every month has. */
export const LAST_DAY = 28;

/** The regular investing that the person set up at the broker, as they typed it in. One value, because its parts only make sense together. */
export interface AutoInvest {
  /** The one of the account. */
  currency: string;
  /** In the smallest unit. */
  monthly: number;
  /** From 1 to 28. */
  day: number;
  goal: number;
  /** When the goal should be reached. */
  until: IsoDate;
  split: {
    name: string;
    /** Whole percents. All together are 100. */
    share: number;
    /** 0.125 is 12.5% a year, over the last 5 years. */
    yearlyReturn: number;
  }[];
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

export interface InvestmentPlan {
  /** Today's value. */
  value: number;
  monthly: number;
  /** From `paymentDates`. */
  payments: readonly IsoDate[];
  today: IsoDate;
  /** The goal date. */
  until: IsoDate;
}

function growth({ value, payments, today, until }: InvestmentPlan, rate: number) {
  const grow = (from: IsoDate) => (1 + rate) ** yearsBetween(from, until);
  return { value: value * grow(today), perUnit: payments.reduce((sum, date) => sum + grow(date), 0) };
}

export function projectedValue(plan: InvestmentPlan, rate: number): number {
  const grown = growth(plan, rate);
  return Math.round(grown.value + plan.monthly * grown.perUnit);
}

/** What to invest each month to reach the goal. 0 when today's value gets there alone, undefined when no payments are left. */
export function monthlyNeeded(plan: InvestmentPlan, goal: number, rate: number): number | undefined {
  const grown = growth(plan, rate);
  if (grown.value >= goal) return 0;
  // Rounded up, because one haléř less would miss the goal.
  return grown.perUnit > 0 ? Math.ceil((goal - grown.value) / grown.perUnit) : undefined;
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
  /** What to invest each month to reach the goal. Undefined when no payments are left. */
  needed: number | undefined;
  /** The same numbers on the way, from today to the goal date. */
  points: { value: number; paid: number; low: number; high: number }[];
}

/** Enough for a smooth line. */
const STEPS = 60;

/** Undefined when the goal date has passed, or when the split isn't complete. */
export function projectionOf({ monthly, day, goal, until, split }: Omit<AutoInvest, 'currency'>, value: number, today: IsoDate): Projection | undefined {
  const rate = averageReturn(split);
  if (rate === undefined || until <= today) return undefined;
  const plan: InvestmentPlan = { value, monthly, payments: paymentDates(day, today, until), today, until };
  const at = (date: IsoDate, growth: number) => projectedValue({ ...plan, payments: plan.payments.filter((one) => one < date), until: date }, growth);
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
  const payments = paymentDates(auto.day, today, until < auto.until ? until : auto.until);
  const plan = { value, monthly: auto.monthly, payments, today, until };
  return { value: projectedValue(plan, rate), paid: projectedValue(plan, 0) };
}

/** AutoInvest as a part of the plan. It ends at the goal date, like the projection. */
export function investingOf({ currency, monthly, day, until }: AutoInvest, from: Month): Investing | undefined {
  const last = Number(until.slice(8)) > day ? until.slice(0, 7) : addMonths(until.slice(0, 7), -1);
  if (last < from) return undefined;
  return { id: 'auto', name: 'AutoInvest', amount: { minor: monthly, currency }, schedule: { kind: 'repeat', every: 1, from, to: last } };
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
