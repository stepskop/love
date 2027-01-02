import { addMonths, amountIn, formatMoney, happensIn, monthsBetween, roundHalfAway, yearOf, type ChangingAmount, type Month, type Schedule } from '@love/core';

/** The only currency until there are exchange rates. See the open questions in docs/next-steps.md. */
export const CURRENCY = 'CZK';

const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const nameOf = (month: Month) => NAMES[Number(month.slice(5)) - 1]!;
export const shortName = (month: Month) => nameOf(month).slice(0, 3);
export const monthName = (month: Month) => `${nameOf(month)} ${yearOf(month)}`;
export const longNames: readonly string[] = NAMES;
export const shortNames = NAMES.map((name) => name.slice(0, 3));
export const monthsOf = (year: number) => monthsBetween(`${year}-01`, `${year}-12`);

/** What income and spending have in common. */
export interface Planned {
  name: string;
  amount: ChangingAmount;
  schedule: Schedule;
  /** Only for expenses. See `isOneTime` in core. */
  oneTime?: boolean;
}
type Timed = Pick<Planned, 'amount' | 'schedule'>;

/** For each month of the year, its amount, or 0. With `paidAfter`, the amount of so many months before. */
export function yearOfItem({ amount, schedule }: Timed, year: number, paidAfter = 0): number[] {
  return monthsOf(year)
    .map((month) => addMonths(month, -paidAfter))
    .map((month) => (happensIn(schedule, month) ? amountIn(amount, month) : 0));
}

/** "28.5", for the small boxes of the preview. */
export function inThousands(minor: number): string {
  const text = String(Math.abs(Math.round(minor / 10_000) / 10));
  return (minor < 0 && text !== '0' ? '−' : '') + text;
}

/** Whole units, for averages and comparisons, where decimals say nothing. */
export const whole = (minor: number) => ({ minor: roundHalfAway(minor / 100) * 100, currency: CURRENCY });
