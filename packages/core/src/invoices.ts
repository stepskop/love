import { amountIn, type IncomeStream } from './income';
import { happensIn, type IsoDate, type Month } from './months';

/** A line on an invoice. */
export interface InvoiceItem {
  name: string;
  /** In the smallest unit. Negative for a deduction. */
  minor: number;
  /** False for what is only on the invoice, such as office rental. */
  reachesBank: boolean;
}

/** What the invoice of a month has on it, from the plan. Postponing changes when money arrives, not what is on the invoice. */
export const invoiceItems = ({ items }: Pick<IncomeStream, 'items'>, month: Month): InvoiceItem[] =>
  items
    .filter(({ schedule }) => happensIn(schedule, month))
    .map(({ name, amount, reachesBank }) => ({ name, minor: amountIn(amount, month), reachesBank }))
    .filter(({ minor }) => minor !== 0);

/** `toBank` is without what is only on the invoice. */
export const invoiceTotals = (items: readonly Omit<InvoiceItem, 'name'>[]) =>
  items.reduce((sums, { minor, reachesBank }) => ({ onInvoice: sums.onInvoice + minor, toBank: sums.toBank + (reachesBank ? minor : 0) }), { onInvoice: 0, toBank: 0 });

const DAY_MS = 24 * 60 * 60_000;

export const addDays = (date: IsoDate, days: number): IsoDate => new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

/** How many days ago something was due. 0 on the day itself and before it. */
export const daysLate = (dueOn: IsoDate, today: IsoDate): number => Math.max(0, (Date.parse(today) - Date.parse(dueOn)) / DAY_MS);
