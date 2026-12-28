import type { TaxSetup } from './taxes';

const formula = (expression: string) => ({ kind: 'formula', expression }) as const;

/**
 * Czech setups to copy from, with the numbers for 2027. They are only data, and everything in them can
 * be edited after copying. `docs/taxes.md` says where each number comes from and what is simplified.
 * The numbers change every January.
 */
export const TAX_TEMPLATES_YEAR = 2027;
export const TAX_TEMPLATES_CHECKED = '28 December 2026';

export const taxTemplates = {
  flat: {
    name: 'Paušální daň',
    currency: 'CZK',
    values: [],
    yearlyIncomeLimit: 1_500_000_00,
    rules: [
      { key: 'flat', name: 'Monthly payment', amount: { kind: 'fixed', minor: 9_661_00 }, per: 'month', collected: 'by_you', dueDay: 20 },
    ],
  },
  expenses: {
    name: 'Paušální výdaje',
    currency: 'CZK',
    // 60% of income counts as expenses, but at most 1 200 000 Kč.
    values: [{ key: 'profit', expression: 'max(income * 40%, income - 1200000)' }],
    rules: [
      {
        key: 'tax',
        name: 'Income tax',
        amount: formula('max(0, profit * 15% + max(0, profit - 1859868) * 8% - 30840)'),
        per: 'year',
        collected: 'by_you',
        dueDay: 1,
        dueMonth: 4,
      },
      {
        key: 'social',
        name: 'Social insurance',
        amount: formula('max(63372, min(2479824, profit * 55%) * 29.2%)'),
        per: 'year',
        collected: 'by_you',
        dueDay: 1,
        dueMonth: 5,
      },
      {
        key: 'health',
        name: 'Health insurance',
        amount: formula('max(41856, profit * 50% * 13.5%)'),
        per: 'year',
        collected: 'by_you',
        dueDay: 1,
        dueMonth: 5,
      },
    ],
  },
  employee: {
    name: 'Employee',
    currency: 'CZK',
    values: [],
    rules: [
      {
        key: 'tax',
        name: 'Income tax',
        amount: formula('max(0, income * 15% + max(0, income - 154989) * 8% - 2570)'),
        per: 'month',
        collected: 'before_payout',
        dueDay: 15,
      },
      { key: 'social', name: 'Social insurance', amount: formula('income * 7.1%'), per: 'month', collected: 'before_payout', dueDay: 15 },
      { key: 'health', name: 'Health insurance', amount: formula('income * 4.5%'), per: 'month', collected: 'before_payout', dueDay: 15 },
    ],
  },
} satisfies Record<string, Omit<TaxSetup, 'id'>>;
