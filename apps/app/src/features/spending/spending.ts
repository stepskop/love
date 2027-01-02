import { addMonths, formatMoney, happensIn, isOneTime, monthsBetween, yearOf, type Month, type Schedule, type SpendingItem, type SpendingPlan, type spendingShares } from '@love/core';

import { CURRENCY, longNames, monthName, monthsOf, nameOf, shortNames } from '../items/items';

/** In this order. An item in another group, from a newer version of the app, is shown under its own. */
export const GROUPS = ['Home', 'Everyday', 'Extras'];

export interface Group {
  name: string;
  /** What goes on in the month, or starts later. */
  items: SpendingItem[];
  perMonth: number;
}

/** The plan as it is in `month`. Without what ended before it, which is there again when an earlier month is picked. */
export function toGroups(items: readonly SpendingItem[], plan: SpendingPlan, month: Month): Group[] {
  const regular = items.filter((item) => !isOneTime(item) && !(item.schedule.kind !== 'once' && item.schedule.to !== undefined && item.schedule.to < month));
  return [...new Set([...GROUPS, ...regular.map(({ group }) => group)])].map((name) => ({
    name,
    items: regular.filter(({ group }) => group === name),
    perMonth: plan.groups.find((one) => one.name === name)?.perMonth ?? 0,
  }));
}

export interface Share {
  name: string;
  /** From 0 to 1. */
  share: number;
}

/** What part of a year's expenses each group has, and the one-time ones at the end. */
export function toShares({ groups, oneTime }: ReturnType<typeof spendingShares>): Share[] {
  const names = [...new Set([...GROUPS, ...groups.keys()])];
  return [...names.map((name) => ({ name, share: groups.get(name) ?? 0 })), { name: 'One-time', share: oneTime }];
}

/** Under a regular expense, as it is in `month`. Nothing when it is simply paid every month. */
export function describeRegular({ schedule, amount }: Pick<SpendingItem, 'schedule' | 'amount'>, month: Month): string | undefined {
  if (schedule.kind === 'once') return undefined;
  const { from, to } = schedule;
  const yearly = schedule.kind === 'repeat' && schedule.every === 12;
  // The first payment of a yearly one says enough, unless it is after more than a year.
  const later = from > addMonths(month, yearly ? 11 : 0);
  const next = (amount.changes ?? []).filter((change) => change.from > month && change.from > from).sort((a, b) => (a.from < b.from ? -1 : 1))[0];
  return sentence([
    monthsOfEach(schedule),
    later && `from ${yearly ? yearOf(from) : monthName(from)}`,
    to !== undefined && `until ${monthName(to)}`,
    next && `${formatMoney({ minor: next.minor, currency: CURRENCY })} from ${monthName(next.from)}`,
  ]);
}

/** Under a one-time expense: "Once", "April to July" or "Every March, until 2029". `year` is the one that is shown. */
export function describeOnce({ schedule }: Pick<SpendingItem, 'schedule'>, year: number): string {
  if (schedule.kind === 'once') return 'Once';
  const { from, to } = schedule;
  const each = monthsOfEach(schedule);
  const name = (month: Month) => (yearOf(month) === year ? nameOf(month) : monthName(month));
  // Only an edit from another device can leave it without an end.
  if (each === undefined) return to === undefined ? `From ${name(from)}` : `${name(from)} to ${name(to)}`;
  return sentence([each, to !== undefined && `until ${schedule.kind === 'repeat' && schedule.every === 12 ? yearOf(to) : monthName(to)}`])!;
}

/** In which months of every year. Missing when it is every month. */
function monthsOfEach(schedule: Exclude<Schedule, { kind: 'once' }>): string | undefined {
  if (schedule.kind === 'months') return [...schedule.months].sort((a, b) => a - b).map((month) => shortNames[month - 1]).join(', ');
  const { every, from } = schedule;
  if (every === 1) return undefined;
  if (every === 12) return `every ${nameOf(from)}`;
  const first = Number(from.slice(5)) - 1;
  return 12 % every === 0 ? longNames.filter((_, i) => (i - first + 12) % every === 0).map((name) => name.slice(0, 3)).join(', ') : `every ${every} months`;
}

function sentence(parts: (string | false | undefined)[]): string | undefined {
  const text = parts.filter(Boolean).join(', ');
  return text === '' ? undefined : text[0]!.toUpperCase() + text.slice(1);
}

/** The month to show after a one-time expense was saved, so that it can be seen: `picked`, or the first one with it in that year, or the first one ever. */
export function monthWith({ schedule }: Pick<SpendingItem, 'schedule'>, picked: Month): Month {
  if (happensIn(schedule, picked)) return picked;
  const first = (months: Month[]) => months.find((month) => happensIn(schedule, month));
  const from = schedule.kind === 'once' ? schedule.month : schedule.from;
  return first(monthsOf(yearOf(picked))) ?? first(monthsBetween(from, addMonths(from, 11))) ?? picked;
}
