import { incomePayments, yearOf, type IncomeItem, type IncomeStream, type Stored } from '@love/core';

import { CURRENCY, describeItem } from '../items/items';

/** A stream with its items, and the items that this version of the app can't read. */
export interface Stream extends IncomeStream {
  /** Its id in Fakturoid, once an invoice was issued for it here. */
  clientId?: string;
  unreadable: { id: string; name: string }[];
}

/** Puts the saved objects together. Items of a removed stream are left out. */
export function toStreams(streams: Stored<'income_stream'>[], items: Stored<'income_item'>[]): Stream[] {
  return streams.map(({ id, name = '', currency = CURRENCY, paidAfter = 0, fakturoidClient }) => {
    const own = items.filter((item) => item.streamId === id).map((item) => ({ item, whole: whole(item, currency) }));
    return {
      id,
      name,
      currency,
      paidAfter,
      ...(fakturoidClient && { clientId: fakturoidClient }),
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

export interface YearTotals {
  invoiced: number;
  /** The part of it that never reaches the bank. */
  invoiceOnly: number;
  toBank: number;
  /** What reaches the bank in each month, January first. */
  months: number[];
}

/** Before postponing. Invoices count in the month they are for, and money in the month it arrives. */
export function yearTotals(streams: IncomeStream[], year: number): YearTotals {
  const totals: YearTotals = { invoiced: 0, invoiceOnly: 0, toBank: 0, months: Array(12).fill(0) };
  // The invoices of the end of this year can be paid in the next one.
  for (const { amount, reachesBank, invoicedIn, plannedFor } of incomePayments(streams, [], `${year}-01`, `${year + 1}-12`)) {
    if (yearOf(invoicedIn) === year) {
      totals.invoiced += amount.minor;
      if (!reachesBank) totals.invoiceOnly += amount.minor;
    }
    if (reachesBank && yearOf(plannedFor) === year) {
      totals.toBank += amount.minor;
      totals.months[Number(plannedFor.slice(5)) - 1]! += amount.minor;
    }
  }
  return totals;
}

/** The months with the most money, from January. None when there are too many of them to say something. */
export function bestMonths(months: number[]): number[] {
  const most = Math.max(...months);
  const best = months.flatMap((minor, i) => (minor === most ? [i] : []));
  return most > 0 && best.length <= 4 ? best : [];
}

/** "Every month, 105 000 Kč from Jul, invoice only" */
export const describeIncome = (item: IncomeItem, year: number) => describeItem(item, year) + (item.reachesBank ? '' : ', invoice only');

/** When the money arrives, as in "In the bank the next month". */
export const DELAYS = ['The same month', 'The next month', 'Two months later'];
export const delayName = (paidAfter: number) => DELAYS[paidAfter] ?? `${paidAfter} months later`;
