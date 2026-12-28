import { define, evaluate, toMinor, type Amount, type NamedValue } from './formula';
import type { Money } from './money';
import { dayIn, monthsBetween, type IsoDate, type Month } from './months';
import { inside } from './problem';

export interface TaxRule {
  /** Later formulas in the same setup can use this tax by its key. */
  key: string;
  name: string;
  amount: Amount;
  /** Decides what `income` means in the formula: the month's or the whole year's. */
  per: 'month' | 'year';
  /** `before_payout` never reaches the bank, as in a job. `by_you` is paid on the due day. */
  collected: 'before_payout' | 'by_you';
  dueDay: number;
  /** Only for yearly taxes: the month of the following year, 1 to 12, in which it is paid. */
  dueMonth?: number;
}

/** What a setup calculates with. */
export interface TaxRules {
  /** Worked out before the taxes, in order. */
  values: NamedValue[];
  rules: TaxRule[];
  /** In the smallest unit. */
  yearlyIncomeLimit?: number;
}

export interface TaxSetup extends TaxRules {
  id: string;
  name: string;
  currency: string;
}

/** In the place of a setup's id: from that month on, nothing is taxed. */
export const NO_TAXES = 'none';

/** The setup that is used from a month on, until the next one. Months before the first one aren't taxed. */
export interface SetupUse {
  from: Month;
  /** Or NO_TAXES. */
  setupId: string;
}

/** Uses another setup from a month on. Months before it, and later changes, stay. */
export function useSetupFrom(uses: readonly SetupUse[], from: Month, setupId: string): SetupUse[] {
  return [...uses.filter((use) => use.from !== from), { from, setupId }]
    .sort((a, b) => (a.from < b.from ? -1 : 1))
    .filter((use, i, all) => use.setupId !== all[i - 1]?.setupId);
}

export interface TaxEntry {
  setupId: string;
  ruleKey: string;
  name: string;
  /** "2027-01" or "2027" */
  period: string;
  dueOn: IsoDate;
  collected: TaxRule['collected'];
  /** Negative when money comes back. */
  amount: Money;
}

/**
 * Runs a setup over one year. `income` is what was paid in each month, January first, in the smallest
 * unit of the setup's currency. A month in which the setup isn't used is `undefined`.
 */
export function calculateTaxes(setup: TaxSetup, year: number, income: readonly (number | undefined)[]): TaxEntry[] {
  const incomeYear = income.reduce<number>((sum, month) => sum + (month ?? 0), 0);

  const run = (per: TaxRule['per'], minor: number, period: string, dueOn: (rule: TaxRule) => IsoDate): TaxEntry[] => {
    const rules = setup.rules.filter((rule) => rule.per === per);
    if (rules.length === 0) return [];
    const names: Record<string, number> = {};
    inside(setup, () => {
      define(names, 'income', minor / 100);
      define(names, 'income_year', incomeYear / 100);
      for (const value of setup.values) define(names, value.key, evaluate(value.expression, names));
    });
    return rules.map((rule) =>
      inside({ id: setup.id, name: rule.name }, () => {
        const { amount } = rule;
        // Later formulas get the exact result, so that only the end is rounded.
        const value = amount.kind === 'fixed' ? amount.minor / 100 : evaluate(amount.expression, names);
        define(names, rule.key, value);
        return {
          setupId: setup.id,
          ruleKey: rule.key,
          name: rule.name,
          period,
          dueOn: dueOn(rule),
          collected: rule.collected,
          amount: { minor: toMinor(value), currency: setup.currency },
        };
      }),
    );
  };

  const months: Month[] = monthsBetween(`${year}-01`, `${year}-12`);
  const monthly = months.flatMap((month, i) => {
    const minor = income[i];
    return minor === undefined ? [] : run('month', minor, month, (rule) => dayIn(month, rule.dueDay));
  });
  if (income.every((month) => month === undefined)) return monthly;
  const following = (rule: TaxRule) => dayIn(`${year + 1}-${String(rule.dueMonth ?? 1).padStart(2, '0')}`, rule.dueDay);
  return [...monthly, ...run('year', incomeYear, String(year), following)];
}
