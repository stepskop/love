import { addMonths, amountIn, oneTimeIncome, yearOf, type IncomeItem, type IncomeStream, type Month, type Postponement, type Stored } from '@love/core';

import { CURRENCY, monthName, nameOf } from '../items/items';
import { describeRegular } from '../spending/spending';

/** A stream with its items, and the items that this version of the app can't read. */
export interface Stream extends IncomeStream {
  unreadable: { id: string; name: string }[];
}

/** Puts the saved objects together. Items of a removed stream are left out. */
export function toStreams(streams: Stored<'income_stream'>[], items: Stored<'income_item'>[]): Stream[] {
  return streams.map(({ id, name = '', currency = CURRENCY, paidAfter = 0 }) => {
    const own = items.filter((item) => item.streamId === id).map((item) => ({ item, whole: whole(item, currency) }));
    return {
      id,
      name,
      currency,
      paidAfter,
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

/** One-time income in a month. */
export interface Once {
  item: IncomeItem;
  /** Who pays it. */
  stream: Stream;
  minor: number;
  invoicedIn: Month;
}

/** The biggest first, as on Expenses. Parts of one item that come together are one line. */
export function onceIn(streams: Stream[], postponements: readonly Postponement[], month: Month): Once[] {
  const found = new Map<string, Once>();
  for (const { streamId, itemId, invoicedIn, amount } of oneTimeIncome(streams, postponements, month)) {
    const stream = streams.find(({ id }) => id === streamId)!;
    const item = stream.items.find(({ id }) => id === itemId)!;
    found.set(itemId, { item, stream, invoicedIn, minor: (found.get(itemId)?.minor ?? 0) + amount.minor });
  }
  return [...found.values()].sort((a, b) => b.minor - a.minor);
}

/** "Northwind, invoice from May" */
export function describeOnce({ item, stream, invoicedIn }: Once, month: Month): string {
  const invoice = invoicedIn !== month && `invoice from ${yearOf(invoicedIn) === yearOf(month) ? nameOf(invoicedIn) : monthName(invoicedIn)}`;
  return [stream.name, invoice, !item.reachesBank && 'invoice only'].filter(Boolean).join(', ');
}

/** The month to show after something one-time was saved: `picked` if a part of it was postponed to it, or the one in which it arrives. */
export function arrivesIn({ id, schedule }: { id: string; schedule: { kind: 'once'; month: Month } }, { paidAfter }: Pick<IncomeStream, 'paidAfter'>, postponements: readonly Postponement[], picked: Month): Month {
  const planned = addMonths(schedule.month, paidAfter);
  const moved = postponements.filter(({ itemId, month }) => itemId === id && month === schedule.month);
  if (moved.some(({ to }) => to === picked)) return picked;
  // All of it can be postponed, and then nothing is left in its own month.
  return moved.find(({ part, to }) => part === 'all' && to > planned)?.to ?? planned;
}

/** Its regular pay that goes on in `month`, or starts later. Months are those in which the money arrives. */
export const regularIn = ({ items, paidAfter }: IncomeStream, month: Month): IncomeItem[] =>
  items.filter(({ schedule }) => schedule.kind !== 'once' && (schedule.to === undefined || addMonths(schedule.to, paidAfter) >= month));

/** The incomes to show in `month`. One is left out after its last regular pay ended and its last one-time pay arrived. */
export function shownIn(streams: Stream[], postponements: readonly Postponement[], month: Month): Stream[] {
  const arrives = ({ id, schedule }: IncomeItem, stream: Stream) => {
    if (schedule.kind !== 'once') return false;
    const moved = postponements.filter((move) => move.itemId === id && move.month === schedule.month).map(({ to }) => to);
    return [addMonths(schedule.month, stream.paidAfter), ...moved].some((one) => one >= month);
  };
  return streams.filter((stream) => stream.items.length === 0 || stream.unreadable.length > 0 || regularIn(stream, month).length > 0 || stream.items.some((item) => arrives(item, stream)));
}

/** Under a regular item, as it is for the money that arrives in `month`: "Jan, Apr, Jul, Oct". Its months are those of the invoice. */
export function describeIncome(item: IncomeItem, { paidAfter }: Pick<IncomeStream, 'paidAfter'>, month: Month): string | undefined {
  const when = describeRegular(item, addMonths(month, -paidAfter));
  if (item.reachesBank) return when;
  return when === undefined ? 'Invoice only' : `${when}, invoice only`;
}

/** What it is on the invoice for the money of `month`, or what it will be when it starts later. */
export function amountFor({ amount, schedule }: IncomeItem, { paidAfter }: Pick<IncomeStream, 'paidAfter'>, month: Month): number {
  const invoicedIn = addMonths(month, -paidAfter);
  return amountIn(amount, schedule.kind !== 'once' && schedule.from > invoicedIn ? schedule.from : invoicedIn);
}

/** When the money arrives, as in "In the bank the next month". */
export const DELAYS = ['The same month', 'The next month', 'Two months later'];
export const delayName = (paidAfter: number) => DELAYS[paidAfter] ?? `${paidAfter} months later`;
