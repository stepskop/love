import {
  happensIn,
  incomePayments,
  itemAmount,
  monthsBetween,
  PlanError,
  yearOf,
  type IncomeItem,
  type IncomeStream,
  type Month,
  type Schedule,
  type Stored,
} from '@love/core';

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

export type Result<T> = { value: T; problem?: undefined } | { value?: undefined; problem: PlanError };

function attempt<T>(calculate: () => T): Result<T> {
  try {
    return { value: calculate() };
  } catch (error) {
    if (error instanceof PlanError) return { problem: error };
    throw error;
  }
}

/** What the item pays in each month of the year, or 0. */
export function yearOfItem(stream: IncomeStream, item: IncomeItem, year: number): Result<number[]> {
  return attempt(() => monthsOf(year).map((month) => (happensIn(item.schedule, month) ? itemAmount(stream, item, month) : 0)));
}

/** What the item pays the first time it is paid in the year. If it isn't paid in that year, the first time ever. */
export function eachTime(stream: IncomeStream, item: IncomeItem, year: number): Result<number> {
  const { schedule } = item;
  const month = monthsOf(year).find((one) => happensIn(schedule, one)) ?? (schedule.kind === 'once' ? schedule.month : schedule.from);
  return attempt(() => itemAmount(stream, item, month));
}

/** Before postponing. A total is missing when any item can't be calculated, because it would be wrong. */
export function yearTotals(streams: IncomeStream[], year: number): Result<{ invoiced: number; toBank: number }> {
  return attempt(() => {
    const totals = { invoiced: 0, toBank: 0 };
    for (const { amount, reachesBank } of incomePayments(streams, [], `${year}-01`, `${year}-12`)) {
      totals.invoiced += amount.minor;
      if (reachesBank) totals.toBank += amount.minor;
    }
    return totals;
  });
}

/** "Jan, Apr, Jul, Oct, formula" */
export function describeItem({ schedule, amount, reachesBank }: IncomeItem, year: number): string {
  const parts = [describeSchedule(schedule, year)];
  if (amount.kind === 'formula') parts.push('formula');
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
