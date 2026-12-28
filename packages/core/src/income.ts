import type { Money } from './money';
import { addMonths, happensIn, monthsBetween, type Month, type Schedule } from './months';

/** An amount that can change over time, such as after a raise. In the smallest unit, and negative for a deduction. */
export interface ChangingAmount {
  /** From the first month on. */
  minor: number;
  /** Each one applies from its month until the next change. So months can't have two amounts, or none. */
  changes?: AmountChange[];
}

export interface AmountChange {
  from: Month;
  minor: number;
}

/** A client or a job. */
export interface IncomeStream {
  id: string;
  name: string;
  currency: string;
  /** How many months after the month of the invoice the money arrives. 0 is the same month. */
  paidAfter: number;
  items: IncomeItem[];
}

export interface IncomeItem {
  id: string;
  name: string;
  amount: ChangingAmount;
  /** The months of its invoices. */
  schedule: Schedule;
  /** False for what is only on the invoice, such as office rental. It still counts as income for taxes. */
  reachesBank: boolean;
}

/** Moves all or a part of one payment to a later month. The item isn't changed, so this can be undone. */
export interface Postponement {
  itemId: string;
  /** The month of the invoice. */
  month: Month;
  /** A part is a positive amount in the smallest unit. A part above the whole payment moves the whole payment. */
  part: 'all' | number;
  to: Month;
}

export interface IncomePayment {
  streamId: string;
  itemId: string;
  invoicedIn: Month;
  /** When the money arrives without postponing. */
  plannedFor: Month;
  /** Taxes and free money count it in this month. */
  paidIn: Month;
  amount: Money;
  reachesBank: boolean;
}

/** The amount on the invoice of a month. The changes can be in any order. */
export function amountIn({ minor, changes = [] }: ChangingAmount, month: Month): number {
  let latest: AmountChange | undefined;
  for (const change of changes) if (change.from <= month && (!latest || change.from >= latest.from)) latest = change;
  return latest ? latest.minor : minor;
}

/** Every payment planned to arrive from `from` to `to`, with postponed ones in their new month, which can be after `to`. */
export function incomePayments(
  streams: readonly IncomeStream[],
  postponements: readonly Postponement[],
  from: Month,
  to: Month,
): IncomePayment[] {
  const moves = new Map<string, Postponement[]>();
  for (const move of postponements) {
    if (move.to <= move.month) throw new Error('Income can only be postponed to a later month');
    const key = `${move.itemId} ${move.month}`;
    moves.set(key, [...(moves.get(key) ?? []), move]);
  }

  const months = monthsBetween(from, to);
  const payments: IncomePayment[] = [];
  for (const stream of streams) {
    for (const item of stream.items) {
      for (const month of months) {
        const invoicedIn = addMonths(month, -stream.paidAfter);
        if (!happensIn(item.schedule, invoicedIn)) continue;
        let left = amountIn(item.amount, invoicedIn);
        const add = (paidIn: Month, minor: number) => {
          if (minor === 0) return;
          const amount = { minor, currency: stream.currency };
          payments.push({ streamId: stream.id, itemId: item.id, invoicedIn, plannedFor: month, paidIn, amount, reachesBank: item.reachesBank });
        };
        for (const move of moves.get(`${item.id} ${invoicedIn}`) ?? []) {
          const size = move.part === 'all' ? Math.abs(left) : Math.min(Math.max(0, move.part), Math.abs(left));
          const moved = left < 0 ? -size : size;
          // If the client pays later than that anyway, postponing changes nothing.
          add(move.to > month ? move.to : month, moved);
          left -= moved;
        }
        add(month, left);
      }
    }
  }
  return payments;
}
