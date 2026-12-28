import {
  calculateSpending, roundHalfAway, yearOf,
  type IncomeStream, type Schedule, type SpendingItem, type SpendingYear, type Stored,
} from '@love/core';

import { CURRENCY, describeItem, monthName, nameOf } from '../items/items';

/** In this order. An item in another group, from a newer version of the app, is shown under its own. */
export const GROUPS = ['Home', 'Everyday', 'Extras'];

export interface Spending {
  items: SpendingItem[];
  /** Items that this version of the app can't read. */
  unreadable: { id: string; name: string }[];
}

export function toSpending(stored: Stored<'spending_item'>[]): Spending {
  const all = stored.map((one) => ({ one, whole: whole(one) }));
  return {
    items: all.flatMap(({ whole }) => whole ?? []),
    unreadable: all.filter(({ whole }) => !whole).map(({ one }) => ({ id: one.id, name: one.name ?? '' })),
  };
}

/** Everything is saved together, so a value is only missing when it is from a newer version. */
function whole({ id, name, group, currency, amount, schedule }: Stored<'spending_item'>): SpendingItem | undefined {
  if (name === undefined || group === undefined || !amount || !schedule || currency !== CURRENCY) return undefined;
  return { id, name, group, currency, amount, schedule };
}

/** Income counts without taxes until the Taxes screen can save them. */
export function yearOfSpending(items: SpendingItem[], streams: IncomeStream[], year: number): SpendingYear {
  const nothing = { startingBalance: 0, postponements: [], taxes: [], investing: [] };
  return calculateSpending({ currency: CURRENCY, rates: {}, start: `${year}-01`, streams, spending: items, ...nothing }, year);
}

export interface Section {
  /** Missing for one-time spending. */
  group?: string;
  items: SpendingItem[];
  /** Ended before the year. After some years there can be many, so the list folds them. */
  ended: SpendingItem[];
  /** In the year. */
  total: number;
  perMonth: number;
  /** Of all spending in the year, from 0 to 1. */
  share: number;
}

/** The groups, and one-time spending at the end. */
export function toSections(items: SpendingItem[], spending: SpendingYear, year: number): Section[] {
  const once = items.filter(({ schedule }) => schedule.kind === 'once');
  const regular = items.filter(({ schedule }) => schedule.kind !== 'once');
  const section = (all: SpendingItem[], total: number, perMonth: number, group?: string): Section => ({
    group,
    items: all.filter(({ schedule }) => !isOver(schedule, year)),
    ended: all.filter(({ schedule }) => isOver(schedule, year)),
    total,
    perMonth,
    share: spending.total > 0 ? total / spending.total : 0,
  });
  const names = [...new Set([...GROUPS, ...regular.map(({ group }) => group)])];
  return [
    ...names.map((name) => {
      const { total = 0, perMonth = 0 } = spending.groups.find((one) => one.name === name) ?? {};
      return section(regular.filter(({ group }) => group === name), total, perMonth, name);
    }),
    section(once.sort((a, b) => (monthOf(a) < monthOf(b) ? -1 : 1)), spending.oneTime, spending.perMonth.oneTime),
  ];
}

const monthOf = ({ schedule }: SpendingItem) => (schedule.kind === 'once' ? schedule.month : schedule.from);

function isOver(schedule: Schedule, year: number): boolean {
  const last = schedule.kind === 'once' ? schedule.month : schedule.to;
  return last !== undefined && yearOf(last) < year;
}

/** Under the name. Nothing for an item that is simply paid every month. */
export function describeSpending(item: SpendingItem, year: number): string | undefined {
  const { schedule } = item;
  if (schedule.kind === 'once') return yearOf(schedule.month) === year ? nameOf(schedule.month) : monthName(schedule.month);
  const text = describeItem(item, year);
  return text === 'Every month' ? undefined : text;
}

/** An average in whole units, because its decimals say nothing. */
export const average = (minor: number) => ({ minor: roundHalfAway(minor / 100) * 100, currency: CURRENCY });

export const percent = (share: number) => `${Math.round(share * 100)}%`;
