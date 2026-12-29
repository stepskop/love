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
}
type Timed = Pick<Planned, 'amount' | 'schedule'>;

/** For each month of the year, its amount, or 0. With `paidAfter`, the amount of so many months before. */
export function yearOfItem({ amount, schedule }: Timed, year: number, paidAfter = 0): number[] {
  return monthsOf(year)
    .map((month) => addMonths(month, -paidAfter))
    .map((month) => (happensIn(schedule, month) ? amountIn(amount, month) : 0));
}

/** The first amount in the year. If there is none in that year, the first time ever. */
export function firstAmount({ amount, schedule }: Timed, year: number): number {
  const month = monthsOf(year).find((one) => happensIn(schedule, one)) ?? (schedule.kind === 'once' ? schedule.month : schedule.from);
  return amountIn(amount, month);
}

/** "Every month, 105 000 Kč from Jul" */
export function describeItem({ schedule, amount }: Timed, year: number): string {
  const parts = [describeSchedule(schedule, year)];
  // Counted in payments: a raise in August first shows in a quarterly bonus in October.
  const paid = monthsOf(year).filter((month) => happensIn(schedule, month));
  const changed = paid.filter((month, i) => i > 0 && amountIn(amount, month) !== amountIn(amount, paid[i - 1]!));
  if (changed.length === 1) parts.push(`${formatMoney({ minor: amountIn(amount, changed[0]!), currency: CURRENCY })} from ${shortName(changed[0]!)}`);
  if (changed.length > 1) parts.push(`changes in ${changed.map(shortName).join(', ')}`);
  return parts.join(', ');
}

function describeSchedule(schedule: Schedule, year: number): string {
  if (schedule.kind === 'once') return `Once, in ${yearOf(schedule.month) === year ? nameOf(schedule.month) : monthName(schedule.month)}`;
  const paid = monthsOf(year).filter((month) => happensIn(schedule, month));
  if (paid.length === 0) return `Not in ${year}`;
  if (paid.length === 12) return 'Every month';
  if (schedule.kind === 'repeat' && schedule.every === 12) return `Every ${nameOf(paid[0]!)}`;
  if (schedule.kind === 'repeat' && schedule.every === 1) return `${shortName(paid[0]!)} to ${shortName(paid.at(-1)!)}`;
  return paid.map(shortName).join(', ');
}

/** "28.5", for the small boxes of the preview. */
export function inThousands(minor: number): string {
  const text = String(Math.abs(Math.round(minor / 10_000) / 10));
  return (minor < 0 && text !== '0' ? '−' : '') + text;
}

/** Whole units, for averages and comparisons, where decimals say nothing. */
export const whole = (minor: number) => ({ minor: roundHalfAway(minor / 100) * 100, currency: CURRENCY });

/** "1 500" */
export const formatCount = (count: number) => String(count).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
