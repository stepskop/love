import { addMonths, dayIn, type IsoDate } from './months';

/** All amounts here are in the smallest unit of the account's currency. Rates are yearly: 0.075 is 7.5%. */

/** Long-term growth of the S&P 500, to compare a plan with. Never used as a promise. */
export const LONG_TERM_GROWTH = { low: 0.075, high: 0.112 };
/** The design doesn't plan with more than this, even when the last 5 years were better. */
export const HIGHEST_PLANNED_RETURN = 0.2;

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
