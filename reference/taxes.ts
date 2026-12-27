import { evaluate } from './formula';
import type { TaxEntry, TaxRule, TaxSetup } from './model';

/** `monthlyIncome` is taxable income by the month it is paid, January first, in whole currency units. */
export function calculateTaxes(setup: TaxSetup, year: number, monthlyIncome: number[]): TaxEntry[] {
  const incomeYear = monthlyIncome.reduce((a, b) => a + b, 0);
  const run = (per: TaxRule['per'], income: number, month: number): TaxEntry[] => {
    const names: Record<string, number> = { income, income_year: incomeYear };
    for (const v of setup.values) names[v.key] = evaluate(v.expression, names);
    return setup.rules.filter((r) => r.per === per).map((r) => {
      const amount = r.amount.kind === 'fixed' ? r.amount.value : evaluate(r.amount.expression, names);
      names[r.key] = amount;
      const two = (n: number) => String(n).padStart(2, '0');
      return {
        ruleKey: r.key, name: r.name, collected: r.collected,
        period: per === 'month' ? `${year}-${two(month)}` : String(year),
        dueOn: per === 'month' ? `${year}-${two(month)}-${two(r.dueDay)}` : `${year + 1}-${two(r.dueMonth ?? 1)}-${two(r.dueDay)}`,
        amount: { minor: Math.round(amount * 100), currency: setup.currency },
      };
    });
  };
  return [...monthlyIncome.flatMap((m, i) => run('month', m, i + 1)), ...run('year', incomeYear, 12)];
}

type Template = Omit<TaxSetup, 'id'>;
const f = (expression: string) => ({ kind: 'formula' as const, expression });

/** Starting points with simplified 2027 numbers. Everything in them can be edited after copying. */
export const templates: Record<'flat' | 'expenses' | 'employee', Template> = {
  flat: {
    name: 'Paušální daň', currency: 'CZK', values: [], yearlyIncomeLimit: 1500000,
    rules: [{ key: 'flat', name: 'Monthly payment', amount: { kind: 'fixed', value: 9661 }, per: 'month', collected: 'by_you', dueDay: 20 }],
  },
  expenses: {
    name: 'Paušální výdaje', currency: 'CZK', values: [{ key: 'profit', expression: 'income * 40%' }],
    rules: [
      { key: 'tax', name: 'Income tax', amount: f('max(0, profit * 15% - 30840)'), per: 'year', collected: 'by_you', dueDay: 1, dueMonth: 4 },
      { key: 'social', name: 'Social insurance', amount: f('max(63372, profit * 55% * 29.2%)'), per: 'year', collected: 'by_you', dueDay: 1, dueMonth: 5 },
      { key: 'health', name: 'Health insurance', amount: f('max(41856, profit * 50% * 13.5%)'), per: 'year', collected: 'by_you', dueDay: 1, dueMonth: 5 },
    ],
  },
  employee: {
    name: 'Employee', currency: 'CZK', values: [],
    rules: [
      { key: 'tax', name: 'Income tax', amount: f('max(0, income * 15% - 2570)'), per: 'month', collected: 'before_payout', dueDay: 15 },
      { key: 'social', name: 'Social insurance', amount: f('income * 7.1%'), per: 'month', collected: 'before_payout', dueDay: 15 },
      { key: 'health', name: 'Health insurance', amount: f('income * 4.5%'), per: 'month', collected: 'before_payout', dueDay: 15 },
    ],
  },
};
