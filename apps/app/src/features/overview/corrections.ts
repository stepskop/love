import { formatAmount, formatMoney, parseMoney, type CorrectionAmount, type PlanPeriod } from '@love/core';

import { CURRENCY } from '../items/items';

const kc = (minor: number) => formatMoney({ minor, currency: CURRENCY });

/** What is typed in the form. Text stays text until it is saved. */
export interface CorrectionDraft {
  kind: 'set' | 'by';
  set: string;
  /** Without a sign. */
  by: string;
  /** More was spent, so less is left. */
  minus: boolean;
}

/** A new one starts with the free money that the month has now. */
export const toCorrectionDraft = (amount: CorrectionAmount | undefined, { freeMoney }: Pick<PlanPeriod, 'freeMoney'>): CorrectionDraft => {
  const by = amount && 'by' in amount ? amount.by : undefined;
  return {
    kind: by === undefined ? 'set' : 'by',
    set: formatAmount({ minor: amount && 'set' in amount ? amount.set : freeMoney, currency: CURRENCY }),
    by: by === undefined ? '' : formatAmount({ minor: Math.abs(by), currency: CURRENCY }),
    minus: by === undefined || by < 0,
  };
};

/** What to save, or what is wrong. */
export function toCorrection({ kind, set, by, minus }: CorrectionDraft): { amount: CorrectionAmount; problem?: undefined } | { amount?: undefined; problem: string } {
  const minor = parseMoney(kind === 'set' ? set : by, CURRENCY)?.minor;
  if (kind === 'set') return minor === undefined ? { problem: 'Enter a number, such as 72 369,50' } : { amount: { set: minor } };
  return minor === undefined || minor <= 0 ? { problem: 'Enter an amount above 0, such as 1 500' } : { amount: { by: minus ? -minor : minor } };
}

export interface Before {
  /** The month without this correction. */
  planned: number;
  /** Counted back from a later month, or the first known month itself. Then there is no plan to compare with. */
  back: boolean;
}

/** What the form says before a correction is saved. `end` is the free money at the end of the month with it. */
export function describeCorrection(amount: CorrectionAmount, end: number, { planned, back }: Before, month: string): string {
  const more = 'set' in amount ? amount.set - planned : amount.by;
  // Earlier months are counted back from this end, so spending more means that there was more before.
  if (back && 'by' in amount) return `Still ${kc(end)} at the end of ${month}. The months before it change.`;
  if (more === 0) return back ? 'The same as now.' : 'The same as planned.';
  return `${kc(end)} at the end of ${month}, ${kc(Math.abs(more))} ${more < 0 ? 'less' : 'more'} than ${back ? 'now' : 'planned'}.`;
}
