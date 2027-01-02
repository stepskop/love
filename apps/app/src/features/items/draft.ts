import { addMonths, formatAmount, isMonth, monthsBetween, parseMoney, type ChangingAmount, type Month, type Schedule } from '@love/core';

import { CURRENCY, monthName, type Planned } from './items';

/** What is typed in the form. Text stays text until it is saved. */
export interface Draft {
  name: string;
  /** The first one is from the beginning. Each one ends when the next one starts. */
  amounts: { text: string; from: Month }[];
  /** `other` is a schedule that the form can't make. It stays as it is until another one is chosen. */
  repeats: 'monthly' | 'quarterly' | 'yearly' | 'custom' | 'once' | 'other';
  /** For `custom`: numbers from 1 to 12. */
  months: number[];
  /** For `once`. */
  month: Month;
  /** The last month, or empty when there is no end. */
  to: Month | '';
  /** The category of an expense. Missing for income, which has none. A one-time expense that repeats needs a last month. */
  oneTime?: boolean;
}

export interface Problems {
  name?: string;
  /** In the order of the amounts. */
  amounts: { text?: string; from?: string }[];
  to?: string;
  months?: string;
}

const typed = (minor: number) => formatAmount({ minor, currency: CURRENCY });

export function toDraft(item: Planned | undefined, year: number, repeats: Draft['repeats'] = 'monthly', month: Month = `${year}-01`, oneTime?: boolean): Draft {
  const schedule = item?.schedule;
  const repeating = schedule?.kind === 'once' ? undefined : schedule;
  const from = repeating?.from ?? `${year}-01`;
  const changes = [...(item?.amount.changes ?? [])].sort((a, b) => (a.from < b.from ? -1 : 1));
  return {
    name: item?.name ?? '',
    amounts: [{ text: item ? typed(item.amount.minor) : '', from }, ...changes.map((change) => ({ text: typed(change.minor), from: change.from }))],
    repeats: schedule ? repeatsOf(schedule) : repeats,
    months: schedule?.kind === 'months' ? schedule.months : [],
    month: schedule?.kind === 'once' ? schedule.month : month,
    to: repeating?.to ?? '',
    ...(oneTime !== undefined && { oneTime }),
  };
}

const EVERY = [['monthly', 1], ['quarterly', 3], ['yearly', 12]] as const;

function repeatsOf(schedule: Schedule): Draft['repeats'] {
  if (schedule.kind === 'once') return 'once';
  if (schedule.kind === 'months') return 'custom';
  return EVERY.find(([, every]) => every === schedule.every)?.[0] ?? 'other';
}

/** How many months after its first one a one-time expense ends, until another month is chosen. */
const USUALLY = { monthly: 2, yearly: 24, custom: 11 };

/** What changes in the form when something repeats in another way. An expense keeps its month, and a one-time one gets a last month. */
export function chooseRepeats(draft: Draft, repeats: Draft['repeats']): Partial<Draft> {
  if (repeats === draft.repeats) return {};
  const months = repeats === 'custom' ? startMonths(draft) : draft.months;
  if (draft.oneTime === undefined) return { repeats, months };
  const [first, ...rest] = draft.amounts;
  const from = draft.repeats === 'once' ? draft.month : first!.from;
  if (repeats === 'once') return { repeats, month: from, to: '' };
  return {
    repeats,
    amounts: [{ ...first!, from }, ...rest],
    months: repeats === 'custom' && months.length === 0 ? [Number(from.slice(5))] : months,
    ...(draft.oneTime && { to: addMonths(from, USUALLY[repeats as keyof typeof USUALLY] ?? 11) }),
  };
}

/** What changes when an expense gets the other category. A regular one goes on without an end, and a one-time one starts as paid once. */
export function chooseCategory(draft: Draft, oneTime: boolean): Partial<Draft> {
  if (oneTime === draft.oneTime) return {};
  if (oneTime) return { ...chooseRepeats(draft, 'once'), oneTime };
  return { ...(draft.repeats === 'once' && chooseRepeats(draft, 'monthly')), to: '', oneTime };
}

/** The months to start from when `custom` is chosen. For quarterly and yearly these are its own, so that one can be moved or added. */
export function startMonths({ repeats, amounts, months }: Draft): number[] {
  if (months.length > 0 || (repeats !== 'quarterly' && repeats !== 'yearly')) return months;
  const first = Number(amounts[0]!.from.slice(5));
  return (repeats === 'yearly' ? [0] : [0, 3, 6, 9]).map((add) => ((first - 1 + add) % 12) + 1).sort((a, b) => a - b);
}

/** One more amount, from the month after the last one. */
export function addAmount({ amounts }: Draft): Draft['amounts'] {
  const last = amounts.map(({ from }) => from).sort().at(-1)!;
  return [...amounts, { text: '', from: addMonths(last, 1) }];
}

/** The first month in which it is paid or invoiced. */
export function firstMonth({ repeats, month, amounts, months }: Draft): Month | undefined {
  const from = amounts[0]!.from;
  if (repeats === 'once') return month;
  return repeats === 'custom' ? monthsBetween(from, addMonths(from, 11)).find((one) => months.includes(Number(one.slice(5)))) : from;
}

/** How many amounts at the beginning are over by `now`. After years there can be many, so the form folds them. */
export function pastAmounts({ amounts, repeats }: Draft, now: Month): number {
  if (repeats === 'once') return 0;
  return Math.max(0, amounts.filter(({ from }) => from <= now).length - 1);
}

/** What to save, or what is wrong. `signed` allows a minus. */
export function readDraft(draft: Draft, { item, signed }: { item?: Planned; signed: boolean }): { fields?: Planned; problems: Problems } {
  const { repeats, month, to } = draft;
  const name = draft.name.trim();
  const once = repeats === 'once';
  const amounts = once ? draft.amounts.slice(0, 1) : draft.amounts;
  const start = amounts[0]!.from;
  const money = amounts.map(({ text }) => parseMoney(text, CURRENCY)?.minor);

  const problems: Problems = {
    ...(!name && { name: 'Enter a name' }),
    amounts: amounts.map(({ from }, i) => ({
      ...(money[i] === undefined && { text: 'Enter a number, such as 72 369,50' }),
      ...(!signed && money[i]! < 0 && { text: 'Enter it without a minus' }),
      ...(i > 0 && from <= start && { from: `Choose a month after ${monthName(start)}` }),
      ...(i > 0 && from > start && amounts.findIndex((one) => one.from === from) < i && { from: `There is already an amount from ${monthName(from)}` }),
      ...(i > 0 && from > start && !once && to !== '' && from > to && { from: `Choose a month up to ${monthName(to)}` }),
    })),
    ...(repeats === 'custom' && draft.months.length === 0 && { months: 'Choose at least one month' }),
    ...(!once && to !== '' && to < start && { to: `Choose a month from ${monthName(start)}` }),
    ...(!once && to === '' && draft.oneTime && { to: 'Choose the last month' }),
  };
  if (problems.name || problems.to || problems.months || problems.amounts.some((one) => one.text || one.from)) return { problems };

  const changes = amounts.slice(1).map(({ from }, i) => ({ from, minor: money[i + 1]! }));
  changes.sort((a, b) => (a.from < b.from ? -1 : 1));
  const amount: ChangingAmount = { minor: money[0]!, ...(changes.length > 0 && { changes }) };
  const every = EVERY.find(([name]) => name === repeats)?.[1] ?? (item?.schedule.kind === 'repeat' ? item.schedule.every : 1);
  const span = { from: start, ...(isMonth(to) && { to }) };
  const schedule: Schedule = once
    ? { kind: 'once', month }
    : repeats === 'custom'
      ? { kind: 'months', months: [...draft.months].sort((a, b) => a - b), ...span }
      : { kind: 'repeat', every, ...span };
  return { fields: { name, amount, schedule, ...(draft.oneTime !== undefined && { oneTime: draft.oneTime && !once }) }, problems };
}

/** Only what the person changed, so that an edit from another device to something else is kept. */
export function changedOnly<T extends object>(fields: T, before: T | undefined): Partial<T> {
  if (!before) return fields;
  return Object.fromEntries(Object.entries(fields).filter(([key, value]) => !same(value, before[key as keyof T]))) as Partial<T>;
}

/** Postgres gives the parts of a saved value back in its own order, so the order must not matter. */
function same(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return a === b;
  const [ours, theirs] = [a, b] as Record<string, unknown>[];
  const keys = Object.keys(ours!);
  return keys.length === Object.keys(theirs!).length && keys.every((key) => same(ours![key], theirs![key]));
}
