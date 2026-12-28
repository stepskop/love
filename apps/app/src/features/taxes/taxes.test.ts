import { taxTemplates, type TaxRule, type TaxSetup } from '@love/core';
import { expect, test } from 'vitest';

import { readOpen, writeOpen, type Open } from './open';
import { readRule, toRuleDraft } from './ruleDraft';
import {
  describePeriod, describeRule, entriesOf, keyFor, namesFor, nextPayments, periodIn, periodsOf, problemIn, sumOf, moveUse, partsOf, taxesIn, withValue, yearOfTaxes, yearWith, toPostpone, partFor, whenPaid, isTaxed, usesFrom,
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

test('the next payments are on three days, without what the employer takes', () => {
  const days = (uses: string, today: string) => nextPayments({ ...data, uses: [{ from: '2027-01', setupId: uses }] }, today).map(({ dueOn, name }) => `${dueOn} ${name}`);
  expect(days('flat', '2026-12-28')).toEqual(['2027-01-20 Monthly payment', '2027-02-20 Monthly payment', '2027-03-20 Monthly payment']);
  expect(days('flat', '2027-02-20')[0]).toBe('2027-02-20 Monthly payment'); // Today still counts.
  expect(days('expenses', '2026-12-28')).toEqual(['2028-04-01 Income tax', '2028-05-01 Social insurance', '2028-05-01 Health insurance']);
  expect(days('expenses', '2028-04-02').slice(0, 2)).toEqual(['2028-05-01 Social insurance', '2028-05-01 Health insurance']);
  expect(days('employee', '2026-12-28')).toEqual([]);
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
  expect([flat.rules[0]!, expenses.rules[0]!, employee.rules[0]!].map(describeRule)).toEqual(['Every month, day 20', 'Once a year, paid the next April', 'Every month, taken before you’re paid']);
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
  const all: Open[] = [{ what: 'new' }, { what: 'start' }, { what: 'tax', key: undefined }, { what: 'tax', key: 'income_tax' }, { what: 'value', key: 'profit' }];
  for (const open of all) expect(readOpen(writeOpen(open))).toEqual(open);
  expect([readOpen(undefined), readOpen('nonsense')]).toEqual([undefined, undefined]);
});

test('payments to postpone are the last ones of the year, by the month the money arrives', () => {
  const [stream] = pay(100_000);
  const deduction = { ...stream!.items[0]!, id: 'd', name: 'Unpaid week', amount: { minor: -5_000_00 } };
  const streams = [{ ...stream!, paidAfter: 1, items: [...stream!.items, deduction] }];
  const move = { id: 'm', itemId: 'p', month: '2027-02', part: 'all', to: '2028-01' } as const;
  const payments = toPostpone({ ...data, streams, postponements: [move] }, YEAR);
  expect(payments).toHaveLength(11); // January's money is from December, before the item starts.
  expect(payments.filter(({ late }) => late).map(({ month, plannedFor, moved }) => [month, plannedFor, moved])).toEqual([
    ['2027-02', '2027-03', move],
    ['2027-09', '2027-10', undefined],
    ['2027-10', '2027-11', undefined],
    ['2027-11', '2027-12', undefined],
  ]);
  expect(payments[0]).toMatchObject({ itemId: 'p', name: 'Northwind, Pay', minor: 100_000_00, late: false });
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
