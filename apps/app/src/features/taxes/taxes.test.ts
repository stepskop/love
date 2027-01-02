import { taxTemplates, type Edit, type TaxRule, type TaxSetup } from '@love/core';
import { describe, expect, test } from 'vitest';

import type { SavedPostponement } from '../plan/plan';
import { readOpen, writeOpen, type Open } from './open';
import { readRule, toRuleDraft } from './ruleDraft';
import {
  describePeriod, describeRule, entriesOf, keyFor, namesFor, nextDay, paymentsFrom, periodIn, periodsOf, problemIn, sumOf, moveUse, partsOf, taxesIn, withValue, yearOfTaxes, yearWith, allOf, invoicesOf, partFor, postponedOf, postponeEdits, withMove, whenPaid, isTaxed, usesFrom, type Move,
} from './taxes';

const YEAR = 2027;
const setup = (id: keyof typeof taxTemplates): TaxSetup => ({ id, ...taxTemplates[id], rules: [...taxTemplates[id].rules] });
const [flat, expenses, employee] = [setup('flat'), setup('expenses'), setup('employee')];
const monthly = { kind: 'repeat', every: 1, from: '2027-01' } as const;
const pay = (whole: number) => [{ id: 's', name: 'Northwind', currency: 'CZK', paidAfter: 0, items: [{ id: 'p', name: 'Pay', amount: { minor: whole * 100 }, schedule: monthly, reachesBank: true }] }];
const data = { streams: pay(100_000), spending: [], setups: [flat, expenses, employee], uses: [{ from: '2027-01', setupId: 'flat' }], postponements: [] };

test('the year has the limit of the last setup, and the taxes of all', () => {
  expect(yearOfTaxes(data, YEAR)).toMatchObject({ last: { setup: { id: 'flat' }, income: 1_200_000_00, leftToLimit: 300_000_00 }, total: 115_932_00, income: 1_200_000_00, kept: 1_084_068_00, keptPerMonth: 90_339_00 });
  const both = { ...data, uses: [{ from: '2027-12', setupId: 'employee' }, { from: '2027-01', setupId: 'flat' }] };
  const { last, total } = yearOfTaxes(both, YEAR);
  expect([last!.setup.id, last!.income]).toEqual(['employee', 100_000_00]);
  expect(total).toBe(11 * 9_661_00 + last!.taxes);
  expect(yearOfTaxes({ ...data, uses: [{ from: '2028-01', setupId: 'flat' }] }, YEAR)).toEqual({
    last: undefined, total: 0, income: 1_200_000_00, kept: 1_200_000_00, keptPerMonth: 100_000_00, parts: [{ key: 'kept', name: 'You keep', minor: 1_200_000_00 }],
  });
});

test('when a setup is paid: the same day every month is one line', () => {
  const lines = (one: TaxSetup) => whenPaid(yearWith(one, data, YEAR).result!);
  expect(lines(flat)).toEqual([{ when: 'Every month, day 20', minor: 9_661_00 }]);
  const { result } = yearWith(expenses, data, YEAR);
  const tax = (key: string) => sumOf(entriesOf(result, key));
  expect(lines(expenses)).toEqual([
    { when: '1 April 2028', minor: tax(expenses.rules[0]!.key) },
    { when: '1 May 2028', minor: tax(expenses.rules[1]!.key) + tax(expenses.rules[2]!.key) },
  ]);
  expect(lines(employee)).toEqual([{ when: 'Taken before you’re paid', minor: yearWith(employee, data, YEAR).result!.taxes }]);
  const share: TaxRule = { ...flat.rules[0]!, amount: { kind: 'formula', expression: 'income * 10%' } };
  const raise = { ...data, streams: pay(100_000).map((one) => ({ ...one, items: one.items.map((item) => ({ ...item, amount: { minor: 100_000_00, changes: [{ from: '2027-07', minor: 110_000_00 }] } })) })) };
  expect(whenPaid(yearWith({ ...flat, rules: [share] }, raise, YEAR).result!)).toEqual([{ when: 'Every month, day 20', minor: undefined }]);
});

test('each tax says when it is paid next, without what the employer takes', () => {
  const next = (use: TaxSetup, today: string, period = {}) => {
    const uses = [{ from: '2027-01', setupId: use.id }];
    const payments = paymentsFrom({ ...data, uses }, today);
    return use.rules.map((rule) => describeRule(rule, YEAR, nextDay(payments, { ...periodsOf(uses)[0]!, ...period }, rule.key)));
  };
  expect(next(flat, '2026-12-28')).toEqual(['Every month, next on 20 January']);
  expect(next(flat, '2027-02-20')).toEqual(['Every month, next on 20 February']); // Today still counts.
  expect(next(flat, '2027-12-21')).toEqual(['Every month, next on 20 January 2028']);
  expect(next(expenses, '2026-12-28')).toEqual(['Yearly, next on 1 April 2028', 'Yearly, next on 1 May 2028', 'Yearly, next on 1 May 2028']);
  expect(next(expenses, '2028-04-02')[0]).toBe('Yearly, next on 1 April 2029');
  expect(new Set(next(employee, '2026-12-28'))).toEqual(new Set(['Every month, taken before you’re paid']));
  // The same taxes in months that are over, or that come later.
  expect(next(flat, '2027-05-01', { to: '2027-03' })).toEqual(['Every month, day 20']);
  expect(next(flat, '2027-05-01', { from: '2027-09' })).toEqual(['Every month, next on 20 September']);
  expect(next(expenses, '2028-06-01', { to: '2027-12' })[0]).toBe('Yearly, paid the next April');
});

test('setups are compared for the whole year, whichever is in use', () => {
  const { result } = yearWith(employee, data, YEAR);
  expect(result!.entries).toHaveLength(36);
  expect(sumOf(entriesOf(result, 'social'))).toBe(85_200_00);
});

test('a mistake in a formula is found before it is saved, also one that needs other income', () => {
  const withFormula = (expression: string): TaxSetup => ({ ...flat, rules: [{ ...flat.rules[0]!, amount: { kind: 'formula', expression } }] });
  expect(problemIn(expenses, data, YEAR)).toBeUndefined();
  expect(problemIn(withFormula('salary * 15%'), data, YEAR)).toBe('Monthly payment: Unknown name: salary.');
  expect(problemIn(withFormula('100 / income'), data, YEAR)).toBe('Monthly payment: Cannot divide by zero.');
  expect(problemIn({ ...expenses, values: [] }, data, YEAR)).toBe('Income tax: Unknown name: profit.');
});

test('a tax gets a name for formulas that is free', () => {
  expect(keyFor('Daň z příjmu', flat)).toBe('dan_z_prijmu');
  expect(keyFor('Flat!', flat)).toBe('flat_2');
  expect([keyFor('Income', flat), keyFor('Max', flat), keyFor('2. pilíř', flat), keyFor('税', flat)]).toEqual(['income_2', 'max_2', 'tax_2_pilir', 'tax']);
});

test('renaming a shared value renames it in formulas, and only whole words', () => {
  const start: TaxSetup = { ...expenses, values: [...expenses.values, { key: 'profit_half', expression: 'profit / 2' }, { key: 'more', expression: 'profit_half + profit' }] };
  const { values, rules } = withValue(start, 'profit', { key: 'base', expression: 'income * 50%' });
  expect(values).toEqual([{ key: 'base', expression: 'income * 50%' }, { key: 'profit_half', expression: 'base / 2' }, { key: 'more', expression: 'profit_half + base' }]);
  expect(rules[2]!.amount).toEqual({ kind: 'formula', expression: 'max(41856, base * 50% * 13.5%)' });
  expect(withValue(flat, undefined, { key: 'a', expression: '1' })).toEqual({ ...flat, values: [{ key: 'a', expression: '1' }] });
});

test('a formula can use what is before it, for the same period', () => {
  expect(namesFor(expenses, { per: 'year', rule: 'social' })).toEqual(['income', 'income_year', 'profit', 'tax']);
  expect(namesFor(expenses, { per: 'year' })).toEqual(['income', 'income_year', 'profit', 'tax', 'social', 'health']);
  expect(namesFor(expenses, { per: 'month' })).toEqual(['income', 'income_year', 'profit']);
  expect(namesFor(expenses, { value: 'profit' })).toEqual(['income', 'income_year']);
});

test('opening and saving a tax changes nothing', () => {
  for (const one of [flat, expenses, employee]) {
    for (const rule of one.rules) expect(readRule(toRuleDraft(rule), rule, one).rule).toEqual(rule);
  }
});

test('says what is missing in a new tax', () => {
  const draft = toRuleDraft(undefined);
  expect(readRule(draft, undefined, flat)).toEqual({ problems: { name: 'Enter a name', amount: 'Enter a number, such as 9 661' } });
  expect(readRule({ ...draft, name: 'Church', kind: 'formula' }, undefined, flat).problems).toEqual({ expression: 'Enter a formula, such as income * 15%' });
  const rule: TaxRule = { key: 'church', name: 'Church', amount: { kind: 'fixed', minor: 100_00 }, per: 'year', collected: 'before_payout', dueDay: 20, dueMonth: 4 };
  expect(readRule({ ...draft, name: ' Church ', amount: '100', per: 'year', before: true }, undefined, flat).rule).toEqual(rule);
});

test('describes taxes, and the months they are used in', () => {
  expect([flat.rules[0]!, expenses.rules[0]!, employee.rules[0]!].map((rule) => describeRule(rule, YEAR))).toEqual(['Every month, day 20', 'Yearly, paid the next April', 'Every month, taken before you’re paid']);
  const uses = [{ from: '2029-01', setupId: 'a' }, { from: '2027-01', setupId: 'a' }, { from: '2027-07', setupId: 'b' }];
  const periods = periodsOf(uses);
  expect(periods).toEqual([{ from: '2027-01', to: '2027-06', setupId: 'a' }, { from: '2027-07', to: '2028-12', setupId: 'b' }, { from: '2029-01', setupId: 'a' }]);
  expect(periods.map(describePeriod)).toEqual(['January to June 2027', 'July 2027 to December 2028', 'From January 2029']);
  expect(describePeriod({ from: '2027-05', to: '2027-05', setupId: 'a' })).toBe('May 2027');
  expect(['2026-12', '2027-06', '2027-07', '2030-01'].map((month) => periodIn(periods, month)!.from)).toEqual(['2027-01', '2027-01', '2027-07', '2029-01']);
  expect(periodIn([], '2027-01')).toBeUndefined();
  expect(periodsOf(moveUse(uses, '2027-07', '2027-10')).map(describePeriod)).toEqual(['January to September 2027', 'October 2027 to December 2028', 'From January 2029']);
});

test('what a period costs is for its own months, in the year it is in', () => {
  const half = taxesIn({ from: '2027-01', to: '2027-06', setupId: 'flat' }, flat, data, YEAR);
  expect([half.year, half.result!.taxes, half.result!.perMonth, half.result!.income]).toEqual([2027, 6 * 9_661_00, 9_661_00, 600_000_00]);
  expect(taxesIn({ from: '2029-04', setupId: 'flat' }, flat, data, YEAR)).toMatchObject({ year: 2029, result: { taxes: 9 * 9_661_00 } });
  expect(taxesIn({ from: '2027-01', to: '2028-12', setupId: 'flat' }, flat, data, 2030).year).toBe(2028);
  expect(taxesIn({ from: '2027-01', setupId: 'expenses' }, expenses, data, YEAR).result!.values).toEqual([480_000_00]); // 40% of income
  expect(taxesIn({ from: '2027-01', setupId: 'expenses' }, { ...expenses, values: [] }, data, YEAR).problem).toBe('Income tax: Unknown name: profit.');
});

test('the same tax with new rates is one part of the income', () => {
  const entries = yearWith(flat, data, YEAR).result!.entries;
  const parts = partsOf({ income: 500, kept: 300, taxes: 100 }, [{ setup: flat, entries: entries.slice(0, 1) }, { setup: { ...flat, id: 'new' }, entries: entries.slice(1, 2) }]);
  expect(parts.map(({ name, minor }) => [name, minor])).toEqual([['You keep', 300], ['Monthly payment', 2 * 9_661_00], ['On the invoice only', 100]]);
});

test('the address says what is open', () => {
  const all: Open[] = [{ what: 'new' }, { what: 'start' }, { what: 'tax', key: undefined }, { what: 'tax', key: 'income_tax' }, { what: 'value', key: 'profit' }, { what: 'postpone', streamId: '0199-ab-7c', month: '2027-10' }];
  for (const open of all) expect(readOpen(writeOpen(open))).toEqual(open);
  expect([readOpen(undefined), readOpen('nonsense')]).toEqual([undefined, undefined]);
});

describe('postponing', () => {
  const [stream] = pay(100_000);
  const item = (id: string, name: string, minor: number, every = 1) => ({ ...stream!.items[0]!, id, name, amount: { minor }, schedule: { ...monthly, every } });
  const rent = item('r', 'Office rental', 8_000_00);
  const week = item('d', 'Unpaid week', -5_000_00, 3);
  const streams = [{ ...stream!, paidAfter: 1, items: [...stream!.items, rent, week] }];
  const move = { id: 'm', itemId: 'p', month: '2027-02', part: 'all', to: '2028-01' } as const;
  const all = (postponements: SavedPostponement[] = []) => invoicesOf({ ...data, streams, postponements }, YEAR);
  const one = (month: string, postponements?: SavedPostponement[]) => all(postponements).find((invoice) => invoice.month === month)!;
  /** What is saved after the edits. */
  const after = (edits: Edit[], before: SavedPostponement[] = []) => {
    const saved = new Map(before.map((one) => [one.id, one]));
    for (const { id, fields, deleted } of edits) {
      if (deleted) saved.delete(id);
      else saved.set(id, { ...saved.get(id), id, ...fields } as SavedPostponement);
    }
    return [...saved.values()];
  };
  const ids = () => {
    let made = 0;
    return () => `new${++made}`;
  };

  test('an invoice is one line in the month the money arrives, and the last ones of the year are shown', () => {
    const invoices = all([move]);
    expect(invoices).toHaveLength(11); // January's money is from December, before the items start.
    expect(invoices.filter(({ late }) => late).map(({ month, plannedFor }) => [month, plannedFor])).toEqual([['2027-02', '2027-03'], ['2027-09', '2027-10'], ['2027-10', '2027-11'], ['2027-11', '2027-12']]);
    expect(one('2027-10')).toMatchObject({ streamId: 's', name: 'Northwind', minor: 103_000_00, parts: [{ name: 'Pay' }, { name: 'Office rental' }, { name: 'Unpaid week', minor: -5_000_00 }] });
    expect(invoicesOf({ ...data, streams: [{ ...streams[0]!, items: [week] }] }, YEAR)).toEqual([]);
  });

  test('a tick moves everything with the deductions, and another one brings it back', () => {
    const edits = postponeEdits(one('2027-10'), allOf(one('2027-10'), '2028-01'), ids());
    const saved = after(edits);
    expect(saved).toEqual(['p', 'r', 'd'].map((itemId, i) => ({ id: `new${i + 1}`, itemId, month: '2027-10', part: 'all', to: '2028-01' })));
    expect(postponedOf(one('2027-10', saved))).toEqual({ state: 'all', minor: 103_000_00, to: ['2028-01'] });
    const moved = { ...data, streams, postponements: saved };
    expect(yearOfTaxes({ ...data, streams }, YEAR).income - yearOfTaxes(moved, YEAR).income).toBe(103_000_00);
    expect(after(postponeEdits(one('2027-10', saved), { parts: new Map(), to: '2028-01' }, ids()), saved)).toEqual([]);
  });

  test('a part of it is postponed, and only what changed is saved', () => {
    const before: SavedPostponement[] = [{ ...move, month: '2027-10', part: 40_000_00 }];
    const invoice = one('2027-10', before);
    expect(postponedOf(invoice)).toEqual({ state: 'some', minor: 40_000_00, to: ['2028-01'] });
    expect(postponeEdits(invoice, { parts: new Map([['p', 40_000_00]]), to: '2028-01' }, ids())).toEqual([]);
    expect(postponeEdits(invoice, { parts: new Map([['p', 40_000_00]]), to: '2028-02' }, ids())).toEqual([{ kind: 'postponement', id: 'm', fields: { to: '2028-02' } }]);
    expect(postponeEdits(invoice, { parts: new Map([['r', 'all']]), to: '2028-01' }, ids())).toEqual([
      { kind: 'postponement', id: 'm', deleted: true },
      { kind: 'postponement', id: 'new1', fields: { itemId: 'r', month: '2027-10', part: 'all', to: '2028-01' } },
    ]);
    // A part above the whole amount, such as after the pay went down, is the whole.
    expect(postponedOf(one('2027-11', [{ ...move, month: '2027-11', part: 200_000_00 }])).minor).toBe(100_000_00);
  });

  test('the form shows what the year would be, which is what it is after saving', () => {
    const before: SavedPostponement[] = [{ ...move, id: 'n', month: '2027-10' }, move];
    const change: Move = { parts: new Map<string, 'all' | number>([['p', 30_000_00], ['r', 'all']]), to: '2028-02' };
    const saved = after(postponeEdits(one('2027-10', before), change, ids()), before);
    const shown = withMove({ ...data, streams, postponements: before }, one('2027-10', before), change);
    expect(yearOfTaxes(shown, YEAR)).toEqual(yearOfTaxes({ ...data, streams, postponements: saved }, YEAR));
  });
});

test('a part to postpone is the whole payment when it is all of it or more', () => {
  expect(['28 500', '28500,00', '30000', '10 000', '0', '-5', 'x', ''].map((text) => partFor(text, 28_500_00))).toEqual(['all', 'all', 'all', 10_000_00, undefined, undefined, undefined, undefined]);
});

test('without a setup, or before the first one, nothing is taxed', () => {
  const none = { from: '2027-01', setupId: 'none' };
  const march = { from: '2027-03', setupId: 'flat' };
  expect(usesFrom([], YEAR)).toEqual([none]);
  expect(usesFrom([march], YEAR)).toEqual([none, march]);
  expect(usesFrom([{ ...march, from: '2026-03' }], YEAR)).toEqual([{ ...march, from: '2026-03' }]);
  expect([isTaxed([]), isTaxed([none]), isTaxed([none, march])]).toEqual([false, false, true]);
  expect(yearOfTaxes({ ...data, uses: [{ from: '2027-01', setupId: 'flat' }, { from: '2027-04', setupId: 'none' }] }, YEAR).total).toBe(3 * 9_661_00);
});
