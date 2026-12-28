import { describe, expect, test } from 'vitest';

import { calculateTaxes, type TaxSetup } from './index';
import { setup } from './sample';

const year = [153500, 125000, 110000, 153500, 125000, 140000, 153500, 125000, 125000, 125000, 125000, 22000].map((whole) => whole * 100);
const total = (taxes: TaxSetup, income: (number | undefined)[]) =>
  calculateTaxes(taxes, 2027, income).reduce((sum, entry) => sum + entry.amount.minor, 0);
const oneMonth = (taxes: TaxSetup, whole: number) => total(taxes, [whole * 100, ...Array(11).fill(undefined)]) / 100;
const oneYear = (taxes: TaxSetup, whole: number) =>
  Object.fromEntries(calculateTaxes(taxes, 2027, [whole * 100, ...Array(11).fill(0)]).map((entry) => [entry.ruleKey, entry.amount.minor / 100]));

describe('the sample year in the design', () => {
  test('flat', () => expect(total(setup('flat'), year)).toBe(115_932_00));
  // 19 335 income tax after the credit, 95 235.80 social and 40 027.50 health, which is raised to 41 856.
  test('expenses', () => expect(Math.round(total(setup('expenses'), year) / 100)).toBe(195_202));
  test('employee', () => expect(total(setup('employee'), year)).toBe(363_505_00));
});

describe('paušální výdaje', () => {
  test('low income pays the minimum insurance and no tax', () =>
    expect(oneYear(setup('expenses'), 200_000)).toEqual({ tax: 0, social: 63372, health: 41856 }));

  test('expenses stop at 1 200 000 Kč', () =>
    // Profit 1 300 000: 195 000 − 30 840, 715 000 * 29.2%, 650 000 * 13.5%.
    expect(oneYear(setup('expenses'), 2_500_000)).toEqual({ tax: 164160, social: 208780, health: 87750 }));

  test('a higher rate and a social insurance limit apply to high profit', () =>
    // Profit 5 000 000: 750 000 + 3 140 132 * 8% − 30 840, 2 479 824 * 29.2%, 2 500 000 * 13.5%.
    expect(oneYear(setup('expenses'), 6_200_000)).toEqual({ tax: 970370.56, social: 724108.61, health: 337500 }));

  test('is paid in the following year', () => {
    const entries = calculateTaxes(setup('expenses'), 2027, year);
    expect(entries.map(({ period, dueOn }) => [period, dueOn])).toEqual([
      ['2027', '2028-04-01'],
      ['2027', '2028-05-01'],
      ['2027', '2028-05-01'],
    ]);
  });
});

describe('employee', () => {
  test('one month of 95 000', () => expect(95_000 - oneMonth(setup('employee'), 95_000)).toBe(72_300));
  test('a low month pays no income tax', () => expect(oneMonth(setup('employee'), 10_000)).toBe(1160));
  test('the part above 154 989 pays 23%', () =>
    // 154 989 * 15% + 45 011 * 23% − 2 570 + 200 000 * 11.6%
    expect(oneMonth(setup('employee'), 200_000)).toBeCloseTo(54_230.88, 2));
});

test('DPP needs only rules, no code', () => {
  const dpp: TaxSetup = {
    id: 'dpp',
    name: 'DPP',
    currency: 'CZK',
    values: [],
    rules: [
      { key: 'tax', name: 'Income tax', amount: { kind: 'formula', expression: 'income * 15%' }, per: 'month', collected: 'before_payout', dueDay: 15 },
      { key: 'insurance', name: 'Insurance', amount: { kind: 'formula', expression: 'if(income >= 12500, income * 11.6%, 0)' }, per: 'month', collected: 'before_payout', dueDay: 15 },
    ],
  };
  expect(15_000 - oneMonth(dpp, 15_000)).toBe(11_010);
  expect(12_500 - oneMonth(dpp, 12_500)).toBe(9_175);
  expect(12_000 - oneMonth(dpp, 12_000)).toBe(10_200);
});

describe('rules', () => {
  const own = (values: TaxSetup['values'], rules: [key: string, expression: string, per?: 'year'][]): TaxSetup => ({
    id: 'own',
    name: 'Own',
    currency: 'CZK',
    values,
    rules: rules.map(([key, expression, per]) => ({
      key,
      name: key,
      amount: { kind: 'formula', expression },
      per: per ?? 'month',
      collected: 'by_you',
      dueDay: 31,
    })),
  });

  test('later formulas use earlier values and results, before rounding', () => {
    const taxes = own([{ key: 'half', expression: 'income / 2' }], [['first', 'half / 3'], ['second', 'first * 3']]);
    const amounts = calculateTaxes(taxes, 2027, [100_00, ...Array(11).fill(undefined)]).map((entry) => entry.amount.minor);
    expect(amounts).toEqual([1667, 5000]);
  });

  test('income is the month or the year, and income_year always the year', () => {
    const taxes = own([], [['a', 'income'], ['b', 'income_year'], ['c', 'income', 'year']]);
    const entries = calculateTaxes(taxes, 2027, Array(12).fill(10_00));
    expect(entries.slice(0, 2).map((entry) => entry.amount.minor)).toEqual([10_00, 120_00]);
    expect(entries.at(-1)).toMatchObject({ period: '2027', dueOn: '2028-01-31', amount: { minor: 120_00 } });
    expect(entries[2]!.dueOn).toBe('2027-02-28');
  });

  test('a month without income still pays a fixed tax, and a month without the setup pays nothing', () => {
    expect(total(setup('flat'), Array(12).fill(0))).toBe(115_932_00);
    expect(total(setup('flat'), [undefined, ...Array(11).fill(0)])).toBe(106_271_00);
    expect(total(setup('expenses'), Array(12).fill(undefined))).toBe(0);
  });

  test('a wrong rule is named, and income can’t be replaced', () => {
    const run = (taxes: TaxSetup) => () => calculateTaxes(taxes, 2027, year);
    expect(run(own([], [['late', 'early'], ['early', '1']]))).toThrow('late: Unknown name: early');
    expect(run(own([{ key: 'income', expression: '0' }], [['a', '1']]))).toThrow('Own: The name income is already used');
  });
});
