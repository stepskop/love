import { formatAmount, parseMoney, type TaxRule, type TaxRules } from '@love/core';

import { CURRENCY } from '../items/items';
import { keyFor } from './taxes';

/** What is typed in the form of a tax. */
export interface RuleDraft {
  name: string;
  kind: 'fixed' | 'formula';
  amount: string;
  expression: string;
  per: TaxRule['per'];
  before: boolean;
  dueDay: number;
  /** For a yearly tax. */
  dueMonth: number;
}

export function toRuleDraft(rule: TaxRule | undefined): RuleDraft {
  const { name = '', amount, per = 'month', collected, dueDay = 20, dueMonth = 4 } = rule ?? {};
  return {
    name,
    kind: amount?.kind ?? 'fixed',
    amount: amount?.kind === 'fixed' ? formatAmount({ minor: amount.minor, currency: CURRENCY }) : '',
    expression: amount?.kind === 'formula' ? amount.expression : '',
    per,
    before: collected === 'before_payout',
    dueDay,
    dueMonth,
  };
}

export interface RuleProblems {
  name?: string;
  amount?: string;
  expression?: string;
}

/** The tax to save, or what is wrong. Whether the formula works is checked with the whole setup. */
export function readRule(draft: RuleDraft, before: TaxRule | undefined, taxes: TaxRules): { rule?: TaxRule; problems: RuleProblems } {
  const name = draft.name.trim();
  const expression = draft.expression.trim();
  const minor = parseMoney(draft.amount, CURRENCY)?.minor;
  const fixed = draft.kind === 'fixed';
  const problems: RuleProblems = {
    ...(!name && { name: 'Enter a name' }),
    ...(fixed && minor === undefined && { amount: 'Enter a number, such as 9 661' }),
    ...(!fixed && !expression && { expression: 'Enter a formula, such as income * 15%' }),
  };
  if (Object.keys(problems).length > 0) return { problems };
  return {
    problems,
    rule: {
      key: before?.key ?? keyFor(name, taxes),
      name,
      amount: fixed ? { kind: 'fixed', minor: minor! } : { kind: 'formula', expression },
      per: draft.per,
      collected: draft.before ? 'before_payout' : 'by_you',
      dueDay: draft.dueDay,
      ...(draft.per === 'year' && { dueMonth: draft.dueMonth }),
    },
  };
}
