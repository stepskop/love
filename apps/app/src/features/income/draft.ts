import { addMonths, formatAmount, isMonth, parseMoney, type ChangingAmount, type IncomeItem, type Month, type Objects, type Schedule } from '@love/core';

import { CURRENCY, monthName } from './income';

/** What is typed in the form. Text stays text until it is saved. */
export interface Draft {
  name: string;
  /** The first one is from the beginning. Each one ends when the next one starts. */
  amounts: { text: string; from: Month }[];
  /** `other` is a schedule that the form can't make. It stays as it is until another one is chosen. */
  repeats: 'monthly' | 'quarterly' | 'once' | 'other';
  /** For `once`. */
  month: Month;
  /** The last month, or empty when there is no end. */
  to: Month | '';
  reachesBank: boolean;
}

export type ItemFields = Omit<Objects['income_item'], 'streamId'>;
export interface Problems {
  name?: string;
  /** In the order of the amounts. */
  amounts: { text?: string; from?: string }[];
  to?: string;
}

const typed = (minor: number) => formatAmount({ minor, currency: CURRENCY });

export function toDraft(item: IncomeItem | undefined, year: number): Draft {
  const schedule = item?.schedule;
  const from = schedule?.kind === 'repeat' ? schedule.from : `${year}-01`;
  const changes = [...(item?.amount.changes ?? [])].sort((a, b) => (a.from < b.from ? -1 : 1));
  return {
    name: item?.name ?? '',
    amounts: [{ text: item ? typed(item.amount.minor) : '', from }, ...changes.map((change) => ({ text: typed(change.minor), from: change.from }))],
    repeats: schedule ? repeatsOf(schedule) : 'monthly',
    month: schedule?.kind === 'once' ? schedule.month : `${year}-01`,
    to: (schedule?.kind === 'repeat' && schedule.to) || '',
    reachesBank: item?.reachesBank ?? true,
  };
}

function repeatsOf(schedule: Schedule): Draft['repeats'] {
  if (schedule.kind === 'once') return 'once';
  return schedule.every === 1 ? 'monthly' : schedule.every === 3 ? 'quarterly' : 'other';
}

/** One more amount, from the month after the last one. */
export function addAmount({ amounts }: Draft): Draft['amounts'] {
  const last = amounts.map(({ from }) => from).sort().at(-1)!;
  return [...amounts, { text: '', from: addMonths(last, 1) }];
}

/** What to save, or what is wrong. */
export function readDraft(draft: Draft, item: IncomeItem | undefined): { fields?: ItemFields; problems: Problems } {
  const { repeats, month, to, reachesBank } = draft;
  const name = draft.name.trim();
  const once = repeats === 'once';
  const amounts = once ? draft.amounts.slice(0, 1) : draft.amounts;
  const start = amounts[0]!.from;
  const money = amounts.map(({ text }) => parseMoney(text, CURRENCY)?.minor);

  const problems: Problems = {
    ...(!name && { name: 'Enter a name' }),
    amounts: amounts.map(({ from }, i) => ({
      ...(money[i] === undefined && { text: 'Enter a number, such as 72 369,50' }),
      ...(i > 0 && from <= start && { from: `Choose a month after ${monthName(start)}` }),
      ...(i > 0 && from > start && amounts.findIndex((one) => one.from === from) < i && { from: `There is already an amount from ${monthName(from)}` }),
      ...(i > 0 && from > start && !once && to !== '' && from > to && { from: `Choose a month up to ${monthName(to)}` }),
    })),
    ...(!once && to !== '' && to < start && { to: `Choose a month from ${monthName(start)}` }),
  };
  if (problems.name || problems.to || problems.amounts.some((one) => one.text || one.from)) return { problems };

  const changes = amounts.slice(1).map(({ from }, i) => ({ from, minor: money[i + 1]! }));
  changes.sort((a, b) => (a.from < b.from ? -1 : 1));
  const amount: ChangingAmount = { minor: money[0]!, ...(changes.length > 0 && { changes }) };
  const every = repeats === 'monthly' ? 1 : repeats === 'quarterly' ? 3 : item?.schedule.kind === 'repeat' ? item.schedule.every : 1;
  const schedule: Schedule = once ? { kind: 'once', month } : { kind: 'repeat', every, from: start, ...(isMonth(to) && { to }) };
  return { fields: { name, amount, schedule, reachesBank }, problems };
}

/** Only what the person changed, so that an edit from another device to something else is kept. */
export function changedOnly(fields: ItemFields, before: ItemFields | undefined): Partial<ItemFields> {
  if (!before) return fields;
  return Object.fromEntries(Object.entries(fields).filter(([key, value]) => !same(value, before[key as keyof ItemFields])));
}

/** Postgres gives the parts of a saved value back in its own order, so the order must not matter. */
function same(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return a === b;
  const [ours, theirs] = [a, b] as Record<string, unknown>[];
  const keys = Object.keys(ours!);
  return keys.length === Object.keys(theirs!).length && keys.every((key) => same(ours![key], theirs![key]));
}
