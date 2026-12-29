import type { Client, Invoice, Invoicing, NewInvoice } from '@love/connections';
import { addDays, daysLate, formatAmount, formatMoney, invoiceItems, invoiceTotals, isDate, parseMoney, yearOf, type InvoiceItem, type IsoDate, type Money, type Month, type PlannedInvoice } from '@love/core';

import type { ColorName } from '../../ui/colors';
import type { Stream } from '../income/income';
import { CURRENCY, nameOf } from '../items/items';

/** What was on an invoice that was issued here, by the id that Love gave it. */
export type IssuedItems = ReadonlyMap<string, InvoiceItem[]>;

/** Requests in a month that Fakturoid allows in its larger plans. */
export const USUAL_REQUESTS = 1_500;

export type Filter = 'all' | 'unpaid' | 'overdue' | 'paid';

/** A credit note asks for nothing, so it isn't waiting. */
export const isUnpaid = ({ status, minor }: Invoice) => (status === 'issued' || status === 'sent') && minor > 0;
export const isOverdue = (invoice: Invoice, today: IsoDate) => isUnpaid(invoice) && daysLate(invoice.dueOn, today) > 0;

export function filtered(invoices: readonly Invoice[], filter: Filter, today: IsoDate): Invoice[] {
  const fits: Record<Filter, (invoice: Invoice) => boolean> = {
    all: () => true,
    unpaid: isUnpaid,
    overdue: (invoice) => isOverdue(invoice, today),
    paid: ({ status }) => status === 'paid',
  };
  return invoices.filter(fits[filter]);
}

const STATUS: Record<Invoice['status'], { text: string; color: ColorName }> = {
  issued: { text: 'Issued', color: 'ink' },
  sent: { text: 'Sent', color: 'ink' },
  paid: { text: 'Paid', color: 'profit' },
  cancelled: { text: 'Cancelled', color: 'inkMuted' },
  uncollectible: { text: 'Written off', color: 'inkMuted' },
};
export const statusOf = (invoice: Invoice, today: IsoDate): { text: string; color: ColorName } =>
  isOverdue(invoice, today) ? { text: 'Overdue', color: 'loss' } : STATUS[invoice.status];

/** One sum for each currency, the main one first. Without anything it is 0. */
function sums(invoices: readonly Invoice[]): Money[] {
  const byCurrency = new Map([[CURRENCY, 0]]);
  for (const { currency, minor } of invoices) byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + minor);
  const all = [...byCurrency].map(([currency, minor]) => ({ minor, currency }));
  return all.filter(({ minor }, i) => minor !== 0 || (i === 0 && all.length === 1));
}
/** "21 000 Kč + €500" */
const sumText = (invoices: readonly Invoice[]) => sums(invoices).map((money) => formatMoney(money)).join(' + ');

const count = (number: number, one: string) => `${number} ${one}${number === 1 ? '' : 's'}`;

export interface Total {
  sum: string;
  /** "2 invoices, overdue included" */
  detail: string;
  any: boolean;
}

export function totalsOf(invoices: readonly Invoice[], today: IsoDate): { waiting: Total; overdue: Total } {
  const unpaid = filtered(invoices, 'unpaid', today);
  const late = filtered(invoices, 'overdue', today);
  const days = Math.max(0, ...late.map(({ dueOn }) => daysLate(dueOn, today)));
  const howLate = `${count(days, 'day')} late`;
  return {
    waiting: { any: unpaid.length > 0, sum: sumText(unpaid), detail: unpaid.length === 0 ? 'Everything is paid' : `${count(unpaid.length, 'invoice')}${late.length > 0 ? ', overdue included' : ''}` },
    overdue: { any: late.length > 0, sum: sumText(late), detail: late.length === 0 ? 'Nothing is late' : late.length === 1 ? `${late[0]!.client}, ${howLate}` : `${late.length} invoices, up to ${howLate}` },
  };
}

/** For the menu of the phone. */
export function waitingText(invoices: readonly Invoice[], today: IsoDate): string {
  const { waiting, overdue } = totalsOf(invoices, today);
  if (!waiting.any) return 'Everything is paid';
  return `${waiting.sum} waiting${overdue.any ? `, ${overdue.sum} overdue` : ''}`;
}

/** What of it reaches the bank. Fakturoid doesn't know that, so it is only known for invoices that were issued here. */
export function toBankOf({ loveId, minor, currency }: Invoice, items: IssuedItems): Money | undefined {
  const own = loveId === undefined ? undefined : items.get(loveId);
  if (!own) return undefined;
  const { onInvoice, toBank } = invoiceTotals(own);
  // It was changed in Fakturoid since.
  return onInvoice === minor ? { minor: toBank, currency } : undefined;
}

const plain = (name: string) => name.trim().toLocaleLowerCase();

/** The income that a client pays: the one it was used for before, or the one with the same name. */
export const streamOf = ({ id, name }: Pick<Client, 'id' | 'name'>, streams: readonly Stream[]): Stream | undefined =>
  streams.find(({ clientId }) => clientId === id) ?? streams.find((stream) => stream.clientId === undefined && plain(stream.name) === plain(name));

/** For Coming up on the Overview. An invoice is for the income of the month it was issued in. */
export const plannedInvoices = ({ invoices }: Pick<Invoicing, 'invoices'>, streams: readonly Stream[], items: IssuedItems): PlannedInvoice[] =>
  invoices
    .filter((invoice) => invoice.currency === CURRENCY && (isUnpaid(invoice) || (invoice.status === 'paid' && invoice.minor > 0)))
    .map((invoice) => ({
      id: invoice.id,
      streamId: streamOf({ id: invoice.clientId, name: invoice.client }, streams)?.id,
      month: invoice.issuedOn.slice(0, 7),
      dueOn: invoice.dueOn,
      amount: toBankOf(invoice, items) ?? { minor: invoice.minor, currency: invoice.currency },
      paid: invoice.status === 'paid',
    }));

/** What is typed in the form. Text stays text until it is issued. */
export interface InvoiceDraft {
  /** Stays the same until it is issued, also when that has to be tried again. */
  id: string;
  clientId: string;
  /** The income that fills in the items, or empty. */
  streamId: string;
  issued: string;
  due: string;
  /** The person chose the due date, so it doesn't follow the issue date any more. */
  ownDue: boolean;
  items: DraftItem[];
  /** The person changed the items, so another month doesn't fill them in again. */
  ownItems: boolean;
}

export interface DraftItem {
  name: string;
  amount: string;
  reachesBank: boolean;
}

export const EMPTY_ITEM: DraftItem = { name: '', amount: '', reachesBank: true };

export interface DraftSources {
  clients: readonly Client[];
  streams: readonly Stream[];
}

/** For the client whose income comes this month. */
export function newDraft(id: string, { clients, streams }: DraftSources, today: IsoDate): InvoiceDraft {
  const month = today.slice(0, 7);
  const pays = (client: Client) => {
    const stream = streamOf(client, streams);
    return stream !== undefined && invoiceItems(stream, month).length > 0;
  };
  const client = clients.find(pays) ?? clients.find((one) => streamOf(one, streams)) ?? clients[0];
  const empty = { id, clientId: '', streamId: '', issued: today, due: '', ownDue: false, items: [EMPTY_ITEM], ownItems: false };
  return client ? withClient(empty, client.id, { clients, streams }) : empty;
}

/** Fills in the items and the due date of another client. */
export function withClient(draft: InvoiceDraft, clientId: string, sources: DraftSources): InvoiceDraft {
  const client = sources.clients.find(({ id }) => id === clientId);
  const stream = client && streamOf(client, sources.streams);
  return withDue(withItems({ ...draft, clientId, streamId: stream?.id ?? '', ownDue: false, ownItems: false }, sources), sources);
}

export const withStream = (draft: InvoiceDraft, streamId: string, sources: DraftSources): InvoiceDraft => withItems({ ...draft, streamId, ownItems: false }, sources);

export const withIssued = (draft: InvoiceDraft, issued: string, sources: DraftSources): InvoiceDraft => {
  const next = { ...draft, issued };
  const month = monthOf(next);
  return withDue(month === undefined || month === monthOf(draft) ? next : withItems(next, sources), sources);
};

/** Nothing while it is being typed. */
const dateIn = (text: string): IsoDate | undefined => (isDate(text) ? text : undefined);
const monthOf = ({ issued }: InvoiceDraft): Month | undefined => dateIn(issued)?.slice(0, 7);

function withItems(draft: InvoiceDraft, { streams }: DraftSources): InvoiceDraft {
  const stream = streams.find(({ id }) => id === draft.streamId);
  const month = monthOf(draft);
  if (draft.ownItems || month === undefined) return draft;
  const items = stream ? invoiceItems(stream, month) : [];
  return { ...draft, items: items.length === 0 ? [EMPTY_ITEM] : items.map(({ name, minor, reachesBank }) => ({ name, amount: formatAmount({ minor, currency: CURRENCY }), reachesBank })) };
}

function withDue(draft: InvoiceDraft, { clients }: DraftSources): InvoiceDraft {
  const issuedOn = dateIn(draft.issued);
  const client = clients.find(({ id }) => id === draft.clientId);
  return draft.ownDue || !issuedOn || !client ? draft : { ...draft, due: addDays(issuedOn, client.dueInDays) };
}

/** "Items, filled in from your January income" */
export function itemsTitle(draft: InvoiceDraft, { streams }: Pick<DraftSources, 'streams'>, today: IsoDate): string {
  const stream = streams.find(({ id }) => id === draft.streamId);
  const month = monthOf(draft);
  if (!stream || month === undefined) return 'Items';
  const name = `${nameOf(month)}${yearOf(month) === yearOf(today) ? '' : ` ${yearOf(month)}`}`;
  if (invoiceItems(stream, month).length === 0) return `Items. You have no income planned from ${stream.name} in ${name}`;
  return draft.ownItems ? 'Items' : `Items, filled in from your ${name} income`;
}

/** An invoice for the same client from the same month, so that nobody gets two by accident. */
export function earlierInvoice(draft: InvoiceDraft, invoices: readonly Invoice[]): Invoice | undefined {
  const month = monthOf(draft);
  return invoices.find(({ clientId, issuedOn, status, minor }) => clientId === draft.clientId && issuedOn.slice(0, 7) === month && status !== 'cancelled' && minor > 0);
}

/** What it adds up to while it is typed. What can't be read counts as nothing. */
export const draftTotals = ({ items }: InvoiceDraft) =>
  invoiceTotals(items.map(({ amount, reachesBank }) => ({ minor: parseMoney(amount, CURRENCY)?.minor ?? 0, reachesBank })));

export interface InvoiceProblems {
  client?: string;
  issued?: string;
  due?: string;
  /** In the order of the items. */
  items: { name?: string; amount?: string }[];
  total?: string;
}

/** What to issue and what to remember about it, or what is wrong. */
export function readInvoice(draft: InvoiceDraft, { clients }: Pick<DraftSources, 'clients'>): { ready?: { invoice: NewInvoice; items: InvoiceItem[] }; problems: InvoiceProblems } {
  const issuedOn = dateIn(draft.issued);
  const dueOn = dateIn(draft.due);
  const items = draft.items.map(({ name, amount, reachesBank }) => ({ name: name.trim(), minor: parseMoney(amount, CURRENCY)?.minor, reachesBank }));
  const complete = items.filter((item): item is InvoiceItem => item.name !== '' && item.minor !== undefined);
  const { onInvoice } = invoiceTotals(complete);
  const problems: InvoiceProblems = {
    ...(!clients.some(({ id }) => id === draft.clientId) && { client: 'Choose a client' }),
    ...(!issuedOn && { issued: 'Pick a date' }),
    ...(!dueOn ? { due: 'Pick a date' } : issuedOn && dueOn < issuedOn && { due: 'It can’t be before the issue date' }),
    items: items.map(({ name, minor }) => ({ ...(!name && { name: 'Enter a name' }), ...(minor === undefined && { amount: 'Such as 1 500' }) })),
    ...(complete.length === items.length && onInvoice <= 0 && { total: 'The invoice has to be for more than 0 Kč.' }),
  };
  const { items: wrong, ...others } = problems;
  if (!issuedOn || !dueOn || Object.keys(others).length > 0 || wrong.some((one) => one.name || one.amount)) return { problems };
  return { ready: { invoice: { id: draft.id, clientId: draft.clientId, issuedOn, dueOn, lines: complete.map(({ name, minor }) => ({ name, minor })) }, items: complete }, problems };
}
