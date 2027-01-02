import { addMonths, formatAmount, formatMoney, overdrawnIn, parseMoney, savedIn, type Edit, type Month, type Savings, type SavingsMove } from '@love/core';

import { changedOnly } from '../items/draft';
import { CURRENCY, monthName } from '../items/items';
import { inYear, WRONG } from './savings';

/** What is typed in the form of a payment that was made before. */
export interface PaymentDraft {
  /** Without a sign. */
  amount: string;
  out: boolean;
  month: Month;
}

export const toPaymentDraft = ({ minor, month }: SavingsMove): PaymentDraft => ({ amount: formatAmount({ minor: Math.abs(minor), currency: CURRENCY }), out: minor < 0, month });

/** The newest first. Ids are in the order in which the payments were made. */
export const paymentsOf = ({ moves }: Savings): SavingsMove[] => [...moves].sort((a, b) => (a.month === b.month ? (a.id < b.id ? 1 : -1) : a.month < b.month ? 1 : -1));

export const describePayment = ({ minor, fromFreeMoney }: SavingsMove): string => (!fromFreeMoney ? 'Set by you, free money stayed as it was' : minor < 0 ? 'Taken out' : 'Put in');

export const paymentName = ({ month }: SavingsMove, now: Month): string => `Payment in ${inYear(month, now)}`;

const withMove = (savings: Savings, old: SavingsMove, ...by: SavingsMove[]): Savings => ({ ...savings, moves: savings.moves.flatMap((move) => (move.id === old.id ? by : move)) });
const tooMuch = (month: Month) => `Then more is taken out in ${monthName(month)} than there is.`;

/** What to save, or what is wrong, and what it does. */
export function readPayment({ amount, out, month }: PaymentDraft, old: SavingsMove, savings: Savings, now: Month): { problem?: string; text: string; edits?: Edit[] } {
  const typed = amount.trim() === '' ? 0 : parseMoney(amount, CURRENCY)?.minor;
  if (typed === undefined) return { problem: WRONG, text: '' };
  if (typed <= 0) return { problem: 'Enter an amount above 0', text: '' };
  const next = { ...old, minor: out ? -typed : typed, month };
  const after = withMove(savings, old, next);
  const below = overdrawnIn(savings, after, now);
  if (below) return { problem: tooMuch(below), text: '' };
  const fields = changedOnly<Partial<SavingsMove>>({ month, minor: next.minor }, old);
  const edits: Edit[] = Object.keys(fields).length > 0 ? [{ kind: 'savings_move', id: old.id, fields }] : [];
  const saved = `${formatMoney({ minor: savedIn(after, now), currency: CURRENCY })} saved.`;
  return { text: [...whatChanges(old, next, now), saved].join(' '), edits };
}

/** "Free money changes from March on." */
function whatChanges(old: SavingsMove, next: SavingsMove, now: Month): string[] {
  if (!old.fromFreeMoney) return ['Free money stays as it is.'];
  if (old.minor === next.minor && old.month === next.month) return [];
  const [first, second] = [old.month, next.month].sort() as [Month, Month];
  if (old.minor !== next.minor) return [`Free money changes from ${inYear(first, now)} on.`];
  // Only another month: from the later one on, it is the same as before.
  const last = addMonths(second, -1);
  return [`Free money changes ${first === last ? `in ${inYear(first, now)}` : `from ${inYear(first, now)} to ${inYear(last, now)}`}.`];
}

/** Why a payment can't be removed, if it can't. */
export function whyNotRemoved(payment: SavingsMove, savings: Savings, now: Month): string | undefined {
  const below = overdrawnIn(savings, withMove(savings, payment), now);
  return below && tooMuch(below);
}
