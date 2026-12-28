import {
  addMonths, calculatePlan, calculateTaxYear, incomePayments, NO_TAXES, parseMoney, roundHalfAway,
  type IsoDate, type Month, type NamedValue, type Postponement, type SetupUse, type TaxEntry, type TaxPreset, type TaxRule, type TaxRules, type TaxSetup, type TaxYear,
} from '@love/core';

import { CURRENCY, monthName, nameOf } from '../items/items';
import { attempt, toPlan, type PlanData, type SavedPostponement } from '../plan/plan';

type Data = Omit<PlanData, 'unreadable'>;

/** What is in use when nothing was chosen. It isn't saved, because it has nothing to change. */
export const NO_SETUP: TaxSetup = { id: NO_TAXES, name: 'No taxes', currency: CURRENCY, values: [], rules: [] };

export const setupOf = ({ id, template }: TaxPreset): TaxSetup => ({ id, ...template });

/** A name that no other setup has: "Paušální daň 2". The list could have the same preset for two years. */
export function freeName(name: string, own: readonly TaxSetup[]): string {
  const taken = (one: string) => own.some((other) => other.name === one);
  let number = 1;
  while (taken(number === 1 ? name : `${name} ${number}`)) number++;
  return number === 1 ? name : `${name} ${number}`;
}

/** Without a setup, or before the first one, there are no taxes. */
export function usesFrom(uses: readonly SetupUse[], year: number): SetupUse[] {
  const start = `${year}-01`;
  return uses.some(({ from }) => from <= start) ? [...uses] : [{ from: start, setupId: NO_TAXES }, ...uses];
}

/** Some months have a setup. */
export const isTaxed = (uses: readonly SetupUse[]) => uses.some(({ setupId }) => setupId !== NO_TAXES);

export const rulesOf = ({ values, rules, yearlyIncomeLimit }: TaxRules): TaxRules => ({ values, rules, ...(yearlyIncomeLimit !== undefined && { yearlyIncomeLimit }) });

export interface YearOfTaxes {
  /** Of the setup that is in use at the end of the year, for its months. */
  last?: TaxYear & { setup: TaxSetup };
  /** For the year, with all its setups. */
  total: number;
  perMonth: number;
}

export function yearOfTaxes(data: Data, year: number): YearOfTaxes {
  const plan = toPlan(data, year);
  const all = plan.taxes
    .filter(({ from, to }) => from <= `${year}-12` && (to === undefined || to >= `${year}-01`))
    .map((use) => ({ ...calculateTaxYear(plan, year, use), setup: use.setup }));
  const total = all.reduce((sum, { taxes }) => sum + taxes, 0);
  return { last: all.at(-1), total, perMonth: roundHalfAway(total / 12) };
}

/** The next payments, on up to three days. What an employer takes isn't here. */
export function nextPayments(data: Data, today: IsoDate): TaxEntry[] {
  // Taxes for the last year can be due until the end of the next one.
  const { taxes } = calculatePlan(toPlan(data, Number(today.slice(0, 4))), addMonths(today.slice(0, 7), 18));
  const own = taxes.filter(({ collected, dueOn, amount }) => collected === 'by_you' && dueOn >= today && amount.minor !== 0);
  const days = [...new Set(own.map(({ dueOn }) => dueOn))].slice(0, 3);
  return own.filter(({ dueOn }) => days.includes(dueOn));
}

export interface DueLine {
  /** Unique in the list. */
  when: string;
  /** Missing when it isn't the same every month. */
  minor?: number;
}

/** When the taxes of a year are paid. What is paid every month on the same day is one line. */
export function whenPaid({ entries }: TaxYear): DueLine[] {
  const lines: DueLine[] = [];
  const own = entries.filter(({ collected }) => collected === 'by_you');
  const monthly = own.filter(({ period }) => period.length === 7);
  for (const day of [...new Set(monthly.map(({ dueOn }) => dueOn.slice(8)))].sort()) {
    const that = monthly.filter(({ dueOn }) => dueOn.slice(8) === day);
    const months = [...new Set(that.map(({ dueOn }) => dueOn))].map((dueOn) => sumOf(that.filter((one) => one.dueOn === dueOn)));
    lines.push({ when: `Every month, day ${Number(day)}`, minor: months.every((minor) => minor === months[0]) ? months[0] : undefined });
  }
  const yearly = own.filter(({ period }) => period.length === 4);
  for (const dueOn of [...new Set(yearly.map(({ dueOn }) => dueOn))].sort()) {
    lines.push({ when: `${Number(dueOn.slice(8))} ${monthName(dueOn.slice(0, 7))}`, minor: sumOf(yearly.filter((one) => one.dueOn === dueOn)) });
  }
  const before = entries.filter(({ collected }) => collected === 'before_payout');
  if (before.length > 0) lines.push({ when: 'Taken before you’re paid', minor: sumOf(before) });
  return lines;
}

/** The whole year with this setup, to compare it with others. */
export function yearWith(setup: TaxSetup, data: Data, year: number) {
  const plan = toPlan({ ...data, uses: [] }, year);
  return attempt(() => calculateTaxYear(plan, year, { setup, streams: 'all', from: `${year}-01`, to: `${year}-12` }));
}

/**
 * Why this setup can't be saved. A mistake would stop every total, so it is found here. A formula can
 * also fail only for some incomes, such as when it divides by it, so no income is tried as well.
 */
export function problemIn(setup: TaxSetup, data: Data, year: number): string | undefined {
  return yearWith(setup, data, year).problem ?? yearWith(setup, { ...data, streams: [] }, year).problem;
}

/** The part of a tax in one year. */
export const entriesOf = (year: TaxYear | undefined, key: string) => (year?.entries ?? []).filter(({ ruleKey }) => ruleKey === key);
export const sumOf = (entries: TaxEntry[]) => entries.reduce((sum, { amount }) => sum + amount.minor, 0);

/** Puts one in the place of the one with `key`, or at the end. */
export function put<T extends { key: string }>(all: readonly T[], key: string | undefined, one: T): T[] {
  return all.some((other) => other.key === key) ? all.map((other) => (other.key === key ? one : other)) : [...all, one];
}

/** "Income tax" is income_tax in formulas. It stays when the tax is renamed. */
export function keyFor(name: string, { values, rules }: TaxRules): string {
  const taken = ['income', 'income_year', 'min', 'max', 'round', 'if', ...values.map(({ key }) => key), ...rules.map(({ key }) => key)];
  const plain = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const key = /^[a-z]/.test(plain) ? plain : `tax_${plain}`.replace(/_$/, '');
  if (!taken.includes(key)) return key;
  let number = 2;
  while (taken.includes(`${key}_${number}`)) number++;
  return `${key}_${number}`;
}

/** Renames a shared value everywhere it is used. */
export function withValue(taxes: TaxRules, key: string | undefined, value: NamedValue): TaxRules {
  const renamed = (expression: string) => (key === undefined ? expression : expression.replace(new RegExp(`\\b${key}\\b`, 'g'), value.key));
  return {
    ...taxes,
    values: put(taxes.values, key, value).map((one) => (one === value ? one : { ...one, expression: renamed(one.expression) })),
    rules: taxes.rules.map((rule) => (rule.amount.kind === 'formula' ? { ...rule, amount: { kind: 'formula', expression: renamed(rule.amount.expression) } } : rule)),
  };
}

/** What a formula can use: the values and taxes before it. A monthly tax can't use a yearly one. */
export function namesFor({ values, rules }: TaxRules, one: { value?: string } | { per: TaxRule['per']; rule?: string }): string[] {
  const before = <T extends { key: string }>(all: readonly T[], key: string | undefined) => {
    const at = all.findIndex((other) => other.key === key);
    return at < 0 ? all : all.slice(0, at);
  };
  const names = ['income', 'income_year'];
  if (!('per' in one)) return [...names, ...before(values, one.value).map(({ key }) => key)];
  return [...names, ...values.map(({ key }) => key), ...before(rules, one.rule).filter(({ per }) => per === one.per).map(({ key }) => key)];
}

/** "Every month, taken before you’re paid" */
export function describeRule({ per, collected, dueMonth = 1 }: TaxRule): string {
  if (per === 'month') return collected === 'before_payout' ? 'Every month, taken before you’re paid' : 'Every month';
  return collected === 'before_payout' ? 'Once a year, taken before you’re paid' : `Once a year, paid the next ${nameOf(`2000-${String(dueMonth).padStart(2, '0')}`)}`;
}

/** When a setup is used: "From January 2027", or "January 2027 to June 2027, from January 2029" */
export function describeUse(uses: readonly SetupUse[], setupId: string): string | undefined {
  const sorted = [...uses].sort((a, b) => (a.from < b.from ? -1 : 1));
  const spans = sorted.flatMap(({ from, setupId: id }, i) => {
    if (id !== setupId) return [];
    const next = sorted[i + 1];
    return next ? `${monthName(from)} to ${monthName(addMonths(next.from, -1))}` : `from ${monthName(from)}`;
  });
  const text = spans.join(', ');
  return text === '' ? undefined : text[0]!.toUpperCase() + text.slice(1);
}

/** The one that is used now, or first if that is later. */
export function usedNow(uses: readonly SetupUse[], month: string): string | undefined {
  const sorted = [...uses].sort((a, b) => (a.from < b.from ? -1 : 1));
  return (sorted.findLast(({ from }) => from <= month) ?? sorted[0])?.setupId;
}

export interface Payment {
  itemId: string;
  /** Of the invoice. */
  month: Month;
  plannedFor: Month;
  name: string;
  minor: number;
  moved?: SavedPostponement;
  /** In the last three months or postponed. The list folds the rest. */
  late: boolean;
}

/** What is planned to arrive in the year, without deductions. */
export function toPostpone({ streams, postponements }: Data, year: number): Payment[] {
  return incomePayments(streams, [], `${year}-01`, `${year}-12`)
    .filter(({ amount }) => amount.minor > 0)
    .map(({ streamId, itemId, invoicedIn, plannedFor, amount }) => {
      const stream = streams.find(({ id }) => id === streamId)!;
      const moved = postponements.find((one) => one.itemId === itemId && one.month === invoicedIn);
      const name = `${stream.name}, ${stream.items.find(({ id }) => id === itemId)!.name}`;
      return { itemId, month: invoicedIn, plannedFor, name, minor: amount.minor, moved, late: moved !== undefined || plannedFor >= `${year}-10` };
    })
    .sort((a, b) => (a.plannedFor < b.plannedFor ? -1 : a.plannedFor > b.plannedFor ? 1 : 0));
}

/** All of it stays all of it when the amount changes later, such as after a raise. */
export function partFor(text: string, minor: number): Postponement['part'] | undefined {
  const typed = parseMoney(text, CURRENCY)?.minor;
  if (typed === undefined || typed <= 0) return undefined;
  return typed >= minor ? 'all' : typed;
}
