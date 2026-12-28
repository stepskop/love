import { formatAmount, namesIn, parseMoney, type Amount, type IncomeItem, type Month, type Objects, type Schedule } from '@love/core';

import { CURRENCY } from './income';

/** What is typed in the form. Text stays text until it is saved. */
export interface Draft {
  name: string;
  kind: Amount['kind'];
  fixed: string;
  expression: string;
  /** What was typed for each name in the formula, in percents. */
  percents: Record<string, string>;
  /** `other` is a schedule that the form can't show. It stays as it is until another one is chosen. */
  repeats: 'monthly' | 'quarterly' | 'once' | 'other';
  /** For `once`. */
  month: Month;
  reachesBank: boolean;
}

/** How the form saves the value of a name in a formula. */
const PERCENT = /^\d+(\.\d+)?%$/;

export type ItemFields = Omit<Objects['income_item'], 'streamId'>;
export type Problems = Partial<Record<'name' | 'fixed' | 'expression', string>> & { percents: Record<string, string> };

export function toDraft(item: IncomeItem | undefined, year: number): Draft {
  const amount = item?.amount;
  const schedule = item?.schedule;
  const values = amount?.kind === 'formula' ? (amount.values ?? []) : [];
  return {
    name: item?.name ?? '',
    kind: amount?.kind ?? 'fixed',
    fixed: amount?.kind === 'fixed' ? formatAmount({ minor: amount.minor, currency: CURRENCY }) : '',
    expression: amount?.kind === 'formula' ? amount.expression : '',
    percents: Object.fromEntries(values.filter(({ expression }) => PERCENT.test(expression)).map(({ key, expression }) => [key, expression.slice(0, -1)])),
    repeats: schedule ? repeatsOf(schedule) : 'monthly',
    month: schedule?.kind === 'once' ? schedule.month : `${year}-01`,
    reachesBank: item?.reachesBank ?? true,
  };
}

function repeatsOf(schedule: Schedule): Draft['repeats'] {
  if (schedule.kind === 'once') return 'once';
  return schedule.every === 1 ? 'monthly' : schedule.every === 3 ? 'quarterly' : 'other';
}

/** The names in the formula that need a value. `base` is known already. */
export const valueNames = (expression: string) => namesIn(expression).filter((name) => name !== 'base');

/** What to save, or what is wrong. A wrong formula is only found when it is calculated, see IncomeForm. */
export function readDraft(draft: Draft, item: IncomeItem | undefined, year: number): { fields?: ItemFields; problems: Problems } {
  const problems: Problems = { percents: {} };
  const name = draft.name.trim();
  if (!name) problems.name = 'Enter a name';
  const amount = readAmount(draft, problems);
  const found = problems.name ?? problems.fixed ?? problems.expression ?? Object.values(problems.percents)[0];
  if (found !== undefined || !amount) return { problems };
  return { fields: { name, amount, schedule: readSchedule(draft, item?.schedule, year), reachesBank: draft.reachesBank }, problems };
}

function readAmount({ kind, fixed, expression, percents }: Draft, problems: Problems): Amount | undefined {
  if (kind === 'fixed') {
    const money = parseMoney(fixed, CURRENCY);
    if (!money) problems.fixed = 'Enter the amount as a number, such as 72 369,50';
    return money && { kind, minor: money.minor };
  }
  if (!expression.trim()) problems.expression = 'Enter a formula, such as base * 10%';
  const values = valueNames(expression).map((key) => {
    const value = `${(percents[key] ?? '').replace(/[\s%]/g, '').replace(',', '.')}%`;
    if (!PERCENT.test(value)) problems.percents[key] = 'Enter a percent, such as 10';
    return { key, expression: value };
  });
  return { kind, expression: expression.trim(), ...(values.length > 0 && { values }) };
}

function readSchedule({ repeats, month }: Draft, before: Schedule | undefined, year: number): Schedule {
  if (repeats === 'once') return { kind: 'once', month };
  // An item that isn't changed keeps its first and last month.
  if (before && repeatsOf(before) === repeats) return before;
  return { kind: 'repeat', every: repeats === 'quarterly' ? 3 : 1, from: `${year}-01` };
}

/** Only what the person changed, so that an edit from another device to something else is kept. */
export function changedOnly(fields: ItemFields, before: ItemFields | undefined): Partial<ItemFields> {
  if (!before) return fields;
  return Object.fromEntries(
    Object.entries(fields).filter(([key, value]) => !same(value, before[key as keyof ItemFields])),
  );
}


/** Postgres gives the parts of a saved value back in its own order, so the order must not matter. */
function same(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return a === b;
  const [ours, theirs] = [a, b] as Record<string, unknown>[];
  const keys = Object.keys(ours!);
  return keys.length === Object.keys(theirs!).length && keys.every((key) => same(ours![key], theirs![key]));
}
