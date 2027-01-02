import {
  addMonths, formatAmount, formatMoney, monthsBetween, overrideIn, parseMoney, planYear, yearOf,
  type AutoInvest, type IsoDate, type Month, type Override, type OverrideEffect,
} from '@love/core';

import { monthName, nameOf } from '../items/items';
import { investingFrom, type PlanData } from '../plan/plan';
import { inThousands } from './investments';

/** The first month that can have an override. */
export const firstCounted = (data: Pick<PlanData, 'start' | 'corrections'>, auto: AutoInvest | undefined, today: IsoDate): Month => investingFrom(data, auto, planYear(today));

/** "May to July 2027" */
export function overrideName({ from, to }: Pick<Override, 'from' | 'to'>): string {
  if (to === undefined) return `From ${monthName(from)}, no end`;
  if (to === from) return monthName(from);
  return `${yearOf(from) === yearOf(to) ? nameOf(from) : monthName(from)} to ${monthName(to)}`;
}

/** "Paused", or how much more or less it is than usual. */
export function overrideDetail(override: Override, { monthly, currency }: Pick<AutoInvest, 'monthly' | 'currency'>): string {
  const more = override.monthly - monthly;
  if (override.monthly === 0) return 'Paused';
  if (more === 0) return 'Same as usual';
  return `${formatMoney({ minor: Math.abs(more), currency })} ${more > 0 ? 'more' : 'less'} than usual`;
}

/** The earliest first. */
export const inOrder = (overrides: readonly Override[] = []) => [...overrides].sort((a, b) => (a.from < b.from ? -1 : 1));

/** What is typed in the form. Text stays text until it is saved. */
export interface OverrideDraft {
  kind: 'pause' | 'other';
  /** Kept while the kind is a pause, in case it is changed back. */
  monthly: string;
  from: Month;
  /** Empty for no end. */
  to: Month | '';
}

/** A new one starts as a pause in the next month that has a payment and no override yet. */
export function toOverrideDraft(override: Override | undefined, { currency, from: start = '', overrides = [] }: AutoInvest, first: Month, now: Month): OverrideDraft {
  if (override) {
    const { monthly, from, to = '' } = override;
    return { kind: monthly === 0 ? 'pause' : 'other', monthly: monthly === 0 ? '' : formatAmount({ minor: monthly, currency }), from, to };
  }
  let from = [now, first, start].sort().at(-1)!;
  while (overrides.some((one) => one.from === from) || overrideIn({ overrides }, from)?.to !== undefined) from = addMonths(from, 1);
  return { kind: 'pause', monthly: '', from, to: from };
}

export interface OverrideProblems {
  monthly?: string;
  from?: string;
  to?: string;
}

/** What to save, or what is wrong. `others` are the overrides that are saved already, without this one. */
export function toOverride({ kind, monthly, from, to }: OverrideDraft, currency: string, others: readonly Override[]): { override?: Override; problems: OverrideProblems } {
  const minor = kind === 'pause' ? 0 : parseMoney(monthly, currency)?.minor;
  const problems: OverrideProblems = {
    ...((minor === undefined || minor < 0) && { monthly: 'Enter an amount, such as 200' }),
    ...(others.some((one) => one.from === from) && { from: 'Another override starts in this month too. Edit that one, or pick another month.' }),
    ...(to !== '' && to < from && { to: 'The last month is before the first one. Pick a later one.' }),
  };
  if (Object.keys(problems).length > 0) return { problems };
  return { override: { from, ...(to !== '' && { to }), monthly: minor! }, problems };
}

/** The first other override that shares a month with this one. */
export const overlapping = (override: Override, others: readonly Override[]) =>
  inOrder(others).find((one) => (override.to === undefined || one.from <= override.to) && (one.to === undefined || one.to >= override.from));

/** Enough to plan ahead. "No end" is for the rest. */
const YEARS_AHEAD = 5;

/** What can be picked, also the month that was saved. */
export const monthsFor = (first: Month, now: Month, ...saved: (Month | '')[]): Month[] =>
  [...new Set([...monthsBetween(first, `${yearOf(now > first ? now : first) + YEARS_AHEAD}-12`), ...saved.filter((month) => month !== '')])].sort();

/** What the form says about an override before it is saved. */
export function effectLines({ payments, freeMoney, projected }: OverrideEffect, pause: boolean, currency: string): { payments: [string, string]; freeMoney: string; projected?: { change: string; total: string } } {
  const compared = (text: string, minor: number) => (minor === 0 ? 'No change' : `${text} ${minor > 0 ? 'more' : 'less'}`);
  const thousands = projected && inThousands(projected.change, currency);
  return {
    payments: [pause ? 'Payments left out' : 'Payments changed', String(payments)],
    freeMoney: compared(formatMoney({ minor: Math.abs(freeMoney), currency }), freeMoney),
    ...(projected && {
      projected: {
        change: compared(formatMoney({ minor: Math.abs(thousands!.minor), currency }), thousands!.minor),
        total: `${formatMoney(inThousands(projected.value, currency))} in total`,
      },
    }),
  };
}
