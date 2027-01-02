import {
  addMonths, calculatePlan, calculateTaxYear, incomePayments, NO_TAXES, parseMoney, roundHalfAway,
  type Edit, type IsoDate, type Month, type NamedValue, type Postponement, type SetupUse, type TaxEntry, type TaxPreset, type TaxRule, type TaxRules, type TaxSetup, type TaxYear,
} from '@love/core';

import { CURRENCY, monthName, monthsOf, nameOf } from '../items/items';
import { attempt, toPlan, type PlanData, type SavedPostponement } from '../plan/plan';

type Data = Omit<PlanData, 'unreadable'>;

/** What is in use when nothing was chosen. It isn't saved, because it has nothing to change. */
export const NO_SETUP: TaxSetup = { id: NO_TAXES, name: 'No taxes', currency: CURRENCY, values: [], rules: [] };

export const setupOf = ({ id, template }: TaxPreset): TaxSetup => ({ id, ...template });

/** Without a setup, or before the first one, there are no taxes. */
export function usesFrom(uses: readonly SetupUse[], year: number): SetupUse[] {
  const start = `${year}-01`;
  return uses.some(({ from }) => from <= start) ? [...uses] : [{ from: start, setupId: NO_TAXES }, ...uses];
}

/** Some months have a setup. */
export const isTaxed = (uses: readonly SetupUse[]) => uses.some(({ setupId }) => setupId !== NO_TAXES);

export const rulesOf = ({ values, rules, yearlyIncomeLimit }: TaxRules): TaxRules => ({ values, rules, ...(yearlyIncomeLimit !== undefined && { yearlyIncomeLimit }) });

/** Where a part of the income goes. */
export interface Part {
  key: string;
  name: string;
  minor: number;
}

export interface YearOfTaxes {
  /** Of the setup that is in use at the end of the year, for its months. */
  last?: TaxYear & { setup: TaxSetup };
  /** For the year, with all its setups. */
  total: number;
  /** All income of the year, also in months without taxes. */
  income: number;
  kept: number;
  keptPerMonth: number;
  parts: Part[];
}

export function yearOfTaxes(data: Data, year: number): YearOfTaxes {
  const plan = toPlan(data, year);
  const all = plan.taxes
    .filter(({ from, to }) => from <= `${year}-12` && (to === undefined || to >= `${year}-01`))
    .map((use) => ({ ...calculateTaxYear(plan, year, use), setup: use.setup }));
  const total = all.reduce((sum, { taxes }) => sum + taxes, 0);
  const { income, kept: toBank } = calculateTaxYear(plan, year, { setup: NO_SETUP, streams: 'all', from: `${year}-01` });
  const kept = toBank - total;
  return { last: all.at(-1), total, income, kept, keptPerMonth: roundHalfAway(kept / 12), parts: partsOf({ income, kept, taxes: total }, all) };
}

/** What is kept, each tax, and what is only on the invoice. The same tax with new rates is one part. */
export function partsOf({ income, kept, taxes }: Pick<TaxYear, 'income' | 'kept' | 'taxes'>, years: { setup: TaxSetup; entries: TaxEntry[] }[]): Part[] {
  const byName = new Map<string, number>();
  for (const { setup, entries } of years) {
    for (const { key, name } of setup.rules) byName.set(name, (byName.get(name) ?? 0) + sumOf(entries.filter(({ ruleKey }) => ruleKey === key)));
  }
  return [
    { key: 'kept', name: 'You keep', minor: kept },
    ...[...byName].map(([name, minor]) => ({ key: `tax ${name}`, name, minor })),
    { key: 'invoice', name: 'On the invoice only', minor: income - taxes - kept },
  ].filter(({ minor }) => minor !== 0);
}

/** What the user pays in the next 18 months, the first one first. What an employer takes isn't here. */
export function paymentsFrom(data: Data, today: IsoDate): TaxEntry[] {
  // Taxes for the last year can be due until the end of the next one.
  const { taxes } = calculatePlan(toPlan(data, Number(today.slice(0, 4))), addMonths(today.slice(0, 7), 18));
  return taxes.filter(({ collected, dueOn, amount }) => collected === 'by_you' && dueOn >= today && amount.minor !== 0).sort((a, b) => (a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : 0));
}

/** The day of the next payment of a tax, for the months of one period. The same taxes can be in use twice. */
export const nextDay = (payments: readonly TaxEntry[], { from, to, setupId }: Period, key: string): IsoDate | undefined =>
  payments.find((one) => {
    const { length } = one.period; // A month or a year.
    return one.setupId === setupId && one.ruleKey === key && one.period >= from.slice(0, length) && (to === undefined || one.period <= to.slice(0, length));
  })?.dueOn;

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

/** "Every month, next on 20 January". Without a next day, such as for taxes that ended: "Every month, day 20". A day in another year than `year` says its year. */
export function describeRule({ per, collected, dueDay, dueMonth = 1 }: TaxRule, year: number, next?: IsoDate): string {
  const often = per === 'month' ? 'Every month' : 'Yearly';
  if (collected === 'before_payout') return `${often}, taken before you’re paid`;
  if (next !== undefined) {
    const month = next.slice(0, 7);
    return `${often}, next on ${Number(next.slice(8))} ${next.startsWith(String(year)) ? nameOf(month) : monthName(month)}`;
  }
  return per === 'month' ? `Every month, day ${dueDay}` : `Yearly, paid the next ${nameOf(`2000-${String(dueMonth).padStart(2, '0')}`)}`;
}

/** Months in a row with the same taxes. */
export interface Period {
  from: Month;
  /** Included. The last one has no end. */
  to?: Month;
  /** Or NO_TAXES. */
  setupId: string;
}

export function periodsOf(uses: readonly SetupUse[]): Period[] {
  const sorted = [...uses].sort((a, b) => (a.from < b.from ? -1 : 1));
  return sorted.map(({ from, setupId }, i) => ({ from, setupId, ...(sorted[i + 1] && { to: addMonths(sorted[i + 1]!.from, -1) }) }));
}

/** "From January 2027", or "January to June 2027" */
export function describePeriod({ from, to }: Period): string {
  if (to === undefined) return `From ${monthName(from)}`;
  if (to === from) return monthName(from);
  return `${from.slice(0, 4) === to.slice(0, 4) ? nameOf(from) : monthName(from)} to ${monthName(to)}`;
}

/** The one that `month` is in, or the first one if all are later. */
export const periodIn = (periods: readonly Period[], month: Month): Period | undefined => periods.findLast(({ from }) => from <= month) ?? periods[0];

/** Starts at another month, and ends when the next one starts. */
export const moveUse = (uses: readonly SetupUse[], from: Month, to: Month): SetupUse[] => uses.map((use) => (use.from === from ? { ...use, from: to } : use));

/** What a period costs in `year`, or in the nearest year it is in. */
export function taxesIn({ from, to }: Period, setup: TaxSetup, data: Data, year: number) {
  const shown = to !== undefined && to < `${year}-01` ? Number(to.slice(0, 4)) : Math.max(year, Number(from.slice(0, 4)));
  const months = monthsOf(shown).filter((month) => month >= from && (to === undefined || month <= to)).length;
  return {
    year: shown,
    ...attempt(() => {
      const plan = toPlan({ ...data, uses: [] }, shown);
      const calculate = (setup: TaxSetup) => calculateTaxYear(plan, shown, { setup, streams: 'all', from, to });
      const result = calculate(setup);
      return { ...result, perMonth: roundHalfAway(result.taxes / months), values: setup.values.map(({ key }) => sumOf(calculate({ ...setup, rules: [ruleFor(key)] }).entries)) };
    }),
  };
}

/** Works out a shared value as if it were a yearly tax, to show it. */
export const ruleFor = (value: string): TaxRule => ({ key: 'value_shown', name: value, amount: { kind: 'formula', expression: value }, per: 'year', collected: 'by_you', dueDay: 1 });

/** One item of an invoice. */
export interface InvoicePart {
  itemId: string;
  name: string;
  /** Negative for a deduction. */
  minor: number;
  moved?: SavedPostponement;
}

/** What one client or job pays in one month. */
export interface Invoice {
  streamId: string;
  name: string;
  month: Month;
  plannedFor: Month;
  /** All parts together. */
  minor: number;
  parts: InvoicePart[];
  /** In the last three months or postponed. The list folds the rest. */
  late: boolean;
}

/** What is planned to arrive in the year, by month. An invoice with only deductions can't be postponed. */
export function invoicesOf({ streams, postponements }: Data, year: number): Invoice[] {
  const all = new Map<string, Invoice>();
  for (const { streamId, itemId, invoicedIn: month, plannedFor, amount } of incomePayments(streams, [], `${year}-01`, `${year}-12`)) {
    const stream = streams.find(({ id }) => id === streamId)!;
    const key = `${plannedFor} ${streamId}`;
    const invoice = all.get(key) ?? { streamId, name: stream.name, month, plannedFor, minor: 0, parts: [], late: plannedFor >= `${year}-10` };
    const moved = postponements.find((one) => one.itemId === itemId && one.month === month);
    invoice.parts.push({ itemId, name: stream.items.find(({ id }) => id === itemId)!.name, minor: amount.minor, moved });
    invoice.minor += amount.minor;
    invoice.late ||= moved !== undefined;
    all.set(key, invoice);
  }
  return [...all.values()].filter(({ parts }) => parts.some(({ minor }) => minor > 0)).sort((a, b) => (a.plannedFor < b.plannedFor ? -1 : a.plannedFor > b.plannedFor ? 1 : 0));
}

const isWhole = ({ moved, minor }: InvoicePart) => moved !== undefined && (moved.part === 'all' || moved.part >= Math.abs(minor));
/** How much of a part is postponed. Negative for a deduction. */
export const movedOf = (part: InvoicePart) => (part.moved === undefined ? 0 : isWhole(part) ? part.minor : Math.sign(part.minor) * Number(part.moved.part));

/** How much of an invoice is postponed, and to which months. */
export function postponedOf({ parts }: Invoice) {
  const to = [...new Set(parts.flatMap(({ moved }) => moved?.to ?? []))].sort();
  const state: 'none' | 'some' | 'all' = to.length === 0 ? 'none' : parts.every(isWhole) ? 'all' : 'some';
  return { state, minor: parts.reduce((sum, part) => sum + movedOf(part), 0), to };
}

/** What to postpone of an invoice, for each of its items that moves. */
export interface Move {
  parts: ReadonlyMap<string, Postponement['part']>;
  to: Month;
}

/** With its deductions, because the client pays it as one amount. */
export const allOf = ({ parts }: Invoice, to: Month): Move => ({ parts: new Map(parts.map(({ itemId }) => [itemId, 'all'])), to });

/** What to save so that exactly `parts` of the invoice are postponed. The rest is back in its own month. */
export function postponeEdits({ parts, month }: Invoice, move: Move, newId: () => string): Edit[] {
  return parts.flatMap(({ itemId, moved }): Edit[] => {
    const part = move.parts.get(itemId);
    if (part === undefined) return moved ? [{ kind: 'postponement', id: moved.id, deleted: true }] : [];
    if (!moved) return [{ kind: 'postponement', id: newId(), fields: { itemId, month, part, to: move.to } }];
    // Only what was changed, so that a change on another device stays.
    const fields = { ...(moved.part !== part && { part }), ...(moved.to !== move.to && { to: move.to }) };
    return Object.keys(fields).length > 0 ? [{ kind: 'postponement', id: moved.id, fields }] : [];
  });
}

/** The data as it would be after that, to show what it does. */
export function withMove<T extends Pick<Data, 'postponements'>>(data: T, { parts, month }: Invoice, move: Move): T {
  const others = data.postponements.filter((one) => one.month !== month || !parts.some(({ itemId }) => itemId === one.itemId));
  return { ...data, postponements: [...others, ...[...move.parts].map(([itemId, part]) => ({ id: itemId, itemId, month, part, to: move.to }))] };
}

/** All of it stays all of it when the amount changes later, such as after a raise. */
export function partFor(text: string, minor: number): Postponement['part'] | undefined {
  const typed = parseMoney(text, CURRENCY)?.minor;
  if (typed === undefined || typed <= 0) return undefined;
  return typed >= minor ? 'all' : typed;
}
