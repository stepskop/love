import { define, evaluate, toMinor, type NamedValue } from './formula';
import type { Money } from './money';
import { happensIn, monthsBetween, type Month, type Schedule } from './months';
import { inside } from './problem';

/** A fixed amount in the smallest unit, or a formula in whole units. */
export type Amount = { kind: 'fixed'; minor: number } | { kind: 'formula'; expression: string };

/** A client or a job. */
export interface IncomeStream {
  id: string;
  name: string;
  currency: string;
  items: IncomeItem[];
}

export interface IncomeItem {
  id: string;
  name: string;
  /** Negative for a deduction. A formula can use `base` and the item's own values. */
  amount: Amount;
  /** What the formula needs, such as target = 10%. */
  values?: NamedValue[];
  /** The months in which it is paid. */
  schedule: Schedule;
  /** False for what is only on the invoice, such as office rental. It still counts as income for taxes. */
  reachesBank: boolean;
}

/** Moves all or a part of one payment to a later month. The item isn't changed, so this can be undone. */
export interface Postponement {
  itemId: string;
  /** The month the payment was planned for. */
  month: Month;
  /** A part is a positive amount in the smallest unit. A part above the whole payment moves the whole payment. */
  part: 'all' | number;
  to: Month;
}

export interface IncomePayment {
  streamId: string;
  itemId: string;
  plannedFor: Month;
  /** Taxes and free money count it in this month. */
  paidIn: Month;
  amount: Money;
  reachesBank: boolean;
}

/** The stream's fixed monthly pay that reaches the bank, in the smallest unit. Formulas know it as `base`. */
export function basePay(stream: IncomeStream, month: Month): number {
  let base = 0;
  for (const { amount, schedule, reachesBank } of stream.items) {
    const monthly = schedule.kind === 'repeat' && schedule.every === 1;
    if (monthly && reachesBank && amount.kind === 'fixed' && happensIn(schedule, month)) base += amount.minor;
  }
  return base;
}

/** What one item pays in a month when it is due, before postponing, in the smallest unit. */
export function itemAmount(stream: IncomeStream, item: IncomeItem, month: Month): number {
  const { amount } = item;
  if (amount.kind === 'fixed') return amount.minor;
  return inside(item, () => {
    const names: Record<string, number> = {};
    define(names, 'base', basePay(stream, month) / 100);
    for (const value of item.values ?? []) define(names, value.key, evaluate(value.expression, names));
    return toMinor(evaluate(amount.expression, names));
  });
}

/** Every payment planned from `from` to `to`, with postponed ones in their new month, which can be after `to`. */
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
        if (!happensIn(item.schedule, month)) continue;
        let left = itemAmount(stream, item, month);
        const add = (paidIn: Month, minor: number) => {
          if (minor === 0) return;
          const amount = { minor, currency: stream.currency };
          payments.push({ streamId: stream.id, itemId: item.id, plannedFor: month, paidIn, amount, reachesBank: item.reachesBank });
        };
        for (const move of moves.get(`${item.id} ${month}`) ?? []) {
          const size = move.part === 'all' ? Math.abs(left) : Math.min(Math.max(0, move.part), Math.abs(left));
          const moved = left < 0 ? -size : size;
          add(move.to, moved);
          left -= moved;
        }
        add(month, left);
      }
    }
  }
  return payments;
}
