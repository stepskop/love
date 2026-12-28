import { yearOf, type Schedule, type SpendingItem, type SpendingYear } from '@love/core';

import { describeItem, monthName, nameOf } from '../items/items';

/** In this order. An item in another group, from a newer version of the app, is shown under its own. */
export const GROUPS = ['Home', 'Everyday', 'Extras'];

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

export const percent = (share: number) => `${Math.round(share * 100)}%`;
