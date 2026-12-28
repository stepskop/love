import { amountIn, formatMoney, happensIn, incomePayments, monthsBetween, yearOf, type IncomeItem, type IncomeStream, type Month, type Schedule, type Stored } from '@love/core';

/** The only currency until there are exchange rates. See the open questions in docs/next-steps.md. */
export const CURRENCY = 'CZK';

const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const nameOf = (month: Month) => NAMES[Number(month.slice(5)) - 1]!;
export const shortName = (month: Month) => nameOf(month).slice(0, 3);
export const monthName = (month: Month) => `${nameOf(month)} ${yearOf(month)}`;
export const monthsOf = (year: number) => monthsBetween(`${year}-01`, `${year}-12`);

/** A stream with its items, and the items that this version of the app can't read. */
export interface Stream extends IncomeStream {
  unreadable: { id: string; name: string }[];
}

/** Puts the saved objects together. Items of a removed stream are left out. */
export function toStreams(streams: Stored<'income_stream'>[], items: Stored<'income_item'>[]): Stream[] {
  return streams.map(({ id, name = '', currency = CURRENCY }) => {
    const own = items.filter((item) => item.streamId === id).map((item) => ({ item, whole: whole(item, currency) }));
    return {
      id,
      name,
      currency,
      items: own.flatMap((one) => one.whole ?? []),
      unreadable: own.filter((one) => !one.whole).map(({ item }) => ({ id: item.id, name: item.name ?? '' })),
    };
  });
}

/** Everything is saved together, so a value is only missing when it is from a newer version. */
function whole({ id, name, amount, schedule, reachesBank }: Stored<'income_item'>, currency: string): IncomeItem | undefined {
  if (name === undefined || !amount || !schedule || reachesBank === undefined || currency !== CURRENCY) return undefined;
  return { id, name, amount, schedule, reachesBank };
}

/** What the item pays in each month of the year, or 0. */
export function yearOfItem({ amount, schedule }: Pick<IncomeItem, 'amount' | 'schedule'>, year: number): number[] {
  return monthsOf(year).map((month) => (happensIn(schedule, month) ? amountIn(amount, month) : 0));
}

/** What the item pays the first time in the year. If it isn't paid in that year, the first time ever. */
export function firstAmount({ amount, schedule }: IncomeItem, year: number): number {
  const month = monthsOf(year).find((one) => happensIn(schedule, one)) ?? (schedule.kind === 'once' ? schedule.month : schedule.from);
  return amountIn(amount, month);
}

/** Before postponing. */
export function yearTotals(streams: IncomeStream[], year: number): { invoiced: number; toBank: number } {
  const totals = { invoiced: 0, toBank: 0 };
  for (const { amount, reachesBank } of incomePayments(streams, [], `${year}-01`, `${year}-12`)) {
    totals.invoiced += amount.minor;
    if (reachesBank) totals.toBank += amount.minor;
  }
  return totals;
}

/** "Every month, 105 000 Kč from Jul" */
export function describeItem({ schedule, amount, reachesBank }: IncomeItem, year: number): string {
  const parts = [describeSchedule(schedule, year)];
  // Counted in payments: a raise in August first shows in a quarterly bonus in October.
  const paid = monthsOf(year).filter((month) => happensIn(schedule, month));
  const changed = paid.filter((month, i) => i > 0 && amountIn(amount, month) !== amountIn(amount, paid[i - 1]!));
  if (changed.length === 1) parts.push(`${formatMoney({ minor: amountIn(amount, changed[0]!), currency: CURRENCY })} from ${shortName(changed[0]!)}`);
  if (changed.length > 1) parts.push(`changes in ${changed.map(shortName).join(', ')}`);
  if (!reachesBank) parts.push('invoice only');
  return parts.join(', ');
}

function describeSchedule(schedule: Schedule, year: number): string {
  if (schedule.kind === 'once') return `Once, in ${yearOf(schedule.month) === year ? nameOf(schedule.month) : monthName(schedule.month)}`;
  const paid = monthsOf(year).filter((month) => happensIn(schedule, month));
  if (paid.length === 0) return `Not in ${year}`;
  if (paid.length === 12) return 'Every month';
  if (schedule.every === 1) return `${shortName(paid[0]!)} to ${shortName(paid.at(-1)!)}`;
  return paid.map(shortName).join(', ');
}

/** "28.5", for the small boxes of the preview. */
export function inThousands(minor: number): string {
  const text = String(Math.abs(Math.round(minor / 10_000) / 10));
  return (minor < 0 && text !== '0' ? '−' : '') + text;
}
