import { roundHalfAway } from './formula';
import type { Money } from './money';
import { addMonths, happensIn, monthsBetween, timesAYear, yearOf, type Month, type Schedule } from './months';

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

/** What reaches the bank in a month. */
export interface IncomeMonth {
  month: Month;
  regular: number;
  /** What is invoiced once. Negative when there are more deductions. */
  oneTime: number;
  /** Planned for this month and moved to a later one, where it is a part of the others. */
  postponed: number;
}

/** A year of income, with what was postponed in its new months. All streams have to be in one currency. */
export interface IncomeYear {
  months: IncomeMonth[];
  toBank: number;
  /** Counted in the month of the invoice, like `invoiceOnly`. */
  invoiced: number;
  /** The part of it that never reaches the bank. */
  invoiceOnly: number;
  /** Invoiced in another year and paid in this one, less what is invoiced in this one and paid in another. */
  otherYear: number;
  /** What reaches the bank from each stream, by its id. */
  streams: Map<string, number>;
}

const isOnce = ({ schedule }: IncomeItem) => schedule.kind === 'once';

/** The first month to look at for everything that is paid from `month` on. Something postponed can come from long before. */
const since = (postponements: readonly Postponement[], month: Month) => postponements.reduce((first, move) => (move.month < first ? move.month : first), month);

export function incomeYear(streams: readonly IncomeStream[], postponements: readonly Postponement[], year: number): IncomeYear {
  const months = monthsBetween(`${year}-01`, `${year}-12`).map((month): IncomeMonth => ({ month, regular: 0, oneTime: 0, postponed: 0 }));
  const byMonth = new Map(months.map((one) => [one.month, one]));
  const once = new Set(streams.flatMap(({ items }) => items.filter(isOnce).map(({ id }) => id)));
  const perStream = new Map(streams.map(({ id }) => [id, 0]));
  let [toBank, invoiced, invoiceOnly] = [0, 0, 0];
  // The invoices of the end of this year can be paid in the next one.
  for (const payment of incomePayments(streams, postponements, since(postponements, `${year}-01`), `${year + 1}-12`)) {
    const { minor } = payment.amount;
    if (yearOf(payment.invoicedIn) === year) {
      invoiced += minor;
      if (!payment.reachesBank) invoiceOnly += minor;
    }
    if (!payment.reachesBank) continue;
    const planned = byMonth.get(payment.plannedFor);
    if (planned && payment.paidIn !== payment.plannedFor) planned.postponed += minor;
    const paid = byMonth.get(payment.paidIn);
    if (!paid) continue;
    paid[once.has(payment.itemId) ? 'oneTime' : 'regular'] += minor;
    toBank += minor;
    perStream.set(payment.streamId, perStream.get(payment.streamId)! + minor);
  }
  return { months, toBank, invoiced, invoiceOnly, otherYear: toBank - (invoiced - invoiceOnly), streams: perStream };
}

/** What is invoiced once and paid in `month`, also what is only on the invoice. A part that was postponed is on its own. */
export function oneTimeIncome(streams: readonly IncomeStream[], postponements: readonly Postponement[], month: Month): IncomePayment[] {
  const only = streams.map((stream) => ({ ...stream, items: stream.items.filter(isOnce) }));
  return incomePayments(only, postponements, since(postponements, month), month).filter(({ paidIn }) => paidIn === month);
}

/** What the regular income of a stream is a month on average, as it is planned for the money that arrives in `month`. A quarterly bonus counts as a third. */
export function regularIncome({ items, paidAfter }: IncomeStream, month: Month): number {
  const invoicedIn = addMonths(month, -paidAfter);
  let perMonth = 0;
  for (const { schedule, amount, reachesBank } of items) {
    if (schedule.kind === 'once' || !reachesBank) continue;
    perMonth += (amountIn(amount, schedule.from > invoicedIn ? schedule.from : invoicedIn) * timesAYear(schedule, invoicedIn)) / 12;
  }
  return roundHalfAway(perMonth);
}
