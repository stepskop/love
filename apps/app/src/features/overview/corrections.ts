import { addMonths, formatAmount, formatMoney, parseMoney, type CorrectionAmount, type PlanPeriod } from '@love/core';

import { CURRENCY, monthName, nameOf } from '../items/items';
import type { PlanData } from '../plan/plan';
import type { Line } from './overview';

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
export const toCorrectionDraft = (amount: CorrectionAmount | undefined, freeMoney: number): CorrectionDraft => {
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
  /** Without this correction, the month is counted back from what is known later. */
  back: boolean;
}

/** What the form says before a correction is saved. `end` is the free money at the end of the month with it. */
export function describeCorrection(amount: CorrectionAmount, end: number, { planned, back }: Before, month: string): string {
  const more = 'set' in amount ? amount.set - planned : amount.by;
  // The amount after this month is known. So spending more means that there was more before.
  if ('by' in amount && end === planned) return `Still ${kc(end)} at the end of ${month}, because you said what you had after it.${back ? ' The months before it change.' : ''}`;
  if (more === 0) return back ? 'The same as counted back.' : 'The same as planned.';
  return `${kc(end)} at the end of ${month}, ${kc(Math.abs(more))} ${more < 0 ? 'less' : 'more'} than ${back ? 'counted back' : 'planned'}.`;
}

/** Why a month or a year has its correction, and the button for it. */
export function describeCorrected({ start, corrections }: Pick<PlanData, 'start' | 'corrections'>, { period, correction }: Pick<PlanPeriod, 'period' | 'correction'>, year: number): Pick<Line, 'detail' | 'correct'> {
  if (period.length === 4) return { detail: correction === 0 ? 'None yet' : 'All months together' };
  const amount = corrections?.find(({ month }) => month === period)?.amount;
  if (amount) {
    const detail = 'set' in amount ? `You set it to ${kc(amount.set)}` : `You spent ${amount.by < 0 ? 'more' : 'less'} than planned`;
    return { detail, correct: 'Edit' };
  }
  if (correction === 0 || !start) return { detail: 'None yet', correct: 'Set' };
  const name = start.month.startsWith(String(year)) ? nameOf(start.month) : monthName(start.month);
  return { detail: start.month === addMonths(period, 1) ? `To what you had on 1 ${name}` : 'None yet', correct: 'Set' };
}
