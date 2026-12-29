import type { Client, Invoice } from '@love/connections';
import { expect, test } from 'vitest';

import { sample } from '../../../../../packages/core/src/sample';
import { invoiceNumbers } from '../navigation/numbers';
import type { Stream } from '../income/income';
import { draftTotals, earlierInvoice, filtered, itemsTitle, newDraft, plannedInvoices, readInvoice, statusOf, streamOf, toBankOf, totalsOf, waitingText, withClient, withIssued, withStream } from './invoices';

const TODAY = '2027-01-04';
const streams: Stream[] = sample().streams.map((stream) => ({ ...stream, unreadable: [] }));
const clients: Client[] = [
  { id: '1', name: 'Acme', dueInDays: 14 },
  { id: '2', name: 'Lumen Studio s.r.o.', dueInDays: 30 },
  { id: '3', name: ' northwind', dueInDays: 14 },
];
const sources = { clients, streams };
const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const invoice = (id: string, more: Partial<Invoice> = {}): Invoice => ({
  id, number: `2026-000${id}`, clientId: '3', client: 'Northwind', issuedOn: '2026-12-20', dueOn: '2027-01-08', minor: 15_000_00, currency: 'CZK', status: 'sent', ...more,
});
const late = invoice('2', { client: 'Lumen', dueOn: '2027-01-01', minor: 6_000_00 });
const all = [
  invoice('1'),
  late,
  invoice('3', { status: 'paid', dueOn: '2026-12-01' }),
  invoice('4', { status: 'cancelled', dueOn: '2026-12-01' }),
  invoice('5', { minor: -500_00, dueOn: '2026-12-01' }),
];

test('what waits and what is late depends on the day', () => {
  const ids = (filter: Parameters<typeof filtered>[1], day = TODAY) => filtered(all, filter, day).map(({ id }) => id);
  expect([ids('all').length, ids('unpaid'), ids('overdue'), ids('paid')]).toEqual([5, ['1', '2'], ['2'], ['3']]);
  expect([ids('overdue', '2027-01-01'), ids('overdue', '2027-01-09')]).toEqual([[], ['1', '2']]);
  expect(all.map((one) => statusOf(one, TODAY).text)).toEqual(['Sent', 'Overdue', 'Paid', 'Cancelled', 'Sent']);

  const { waiting, overdue } = totalsOf(all, TODAY);
  expect([plain(waiting.sum), waiting.detail, plain(overdue.sum), overdue.detail]).toEqual(['21 000 Kč', '2 invoices, overdue included', '6 000 Kč', 'Lumen, 3 days late']);
  expect(totalsOf(all, '2027-01-09').overdue.detail).toBe('2 invoices, up to 8 days late');
  expect(totalsOf([invoice('1')], TODAY)).toMatchObject({ waiting: { detail: '1 invoice' }, overdue: { any: false, detail: 'Nothing is late' } });
  expect(plain(totalsOf([], TODAY).waiting.sum)).toBe('0 Kč');
  // Never added together.
  expect(plain(totalsOf([invoice('1'), invoice('2', { currency: 'EUR', minor: 500_00 })], TODAY).waiting.sum)).toBe('15 000 Kč + €500');
  expect(plain(totalsOf([invoice('2', { currency: 'EUR', minor: 500_00 })], TODAY).waiting.sum)).toBe('€500');

  expect(plain(waitingText(all, TODAY))).toBe('21 000 Kč waiting, 6 000 Kč overdue');
  expect(waitingText([], TODAY)).toBe('Everything is paid');
  expect(invoiceNumbers({ invoices: all }, TODAY).overdue).toBe(1);
  expect(invoiceNumbers(undefined, TODAY)).toEqual({ invoices: 'What is waiting and what is late', overdue: 0 });
});

test('what reaches the bank is known only for what was issued here, and not when it was changed in Fakturoid', () => {
  const items = new Map([['mine', [{ name: 'Pay', minor: 14_000_00, reachesBank: true }, { name: 'Rental', minor: 1_000_00, reachesBank: false }]]]);
  expect(toBankOf(invoice('1', { loveId: 'mine' }), items)).toEqual({ minor: 14_000_00, currency: 'CZK' });
  expect(toBankOf(invoice('1', { loveId: 'mine', minor: 16_000_00 }), items)).toBeUndefined();
  expect([toBankOf(invoice('1'), items), toBankOf(invoice('1', { loveId: 'other' }), items)]).toEqual([undefined, undefined]);
  expect(plannedInvoices({ invoices: [invoice('1', { loveId: 'mine' }), late, ...all.slice(2), invoice('6', { currency: 'EUR' })] }, streams, items)).toEqual([
    { id: '1', streamId: 'northwind', month: '2026-12', dueOn: '2027-01-08', amount: { minor: 14_000_00, currency: 'CZK' }, paid: false },
    { id: '2', streamId: undefined, month: '2026-12', dueOn: '2027-01-01', amount: { minor: 6_000_00, currency: 'CZK' }, paid: false },
    { id: '3', streamId: 'northwind', month: '2026-12', dueOn: '2026-12-01', amount: { minor: 15_000_00, currency: 'CZK' }, paid: true },
  ]);
});

test('a client is matched by its name, or by what was chosen before', () => {
  expect([streamOf(clients[0]!, streams), streamOf(clients[1]!, streams)?.id, streamOf(clients[2]!, streams)?.id]).toEqual([undefined, undefined, 'northwind']);
  const chosen = streams.map((stream) => (stream.id === 'lumen' ? { ...stream, clientId: '2' } : stream));
  expect(streamOf(clients[1]!, chosen)?.id).toBe('lumen');
  // One that belongs to another client isn't taken by its name.
  expect(streamOf(clients[2]!, streams.map((stream) => ({ ...stream, clientId: '9' })))).toBeUndefined();
});

test('a new invoice is filled in from the month of its issue date', () => {
  const draft = newDraft('id', sources, TODAY);
  expect(draft).toMatchObject({ clientId: '3', streamId: 'northwind', issued: '2027-01-04', due: '2027-01-18' });
  expect(draft.items).toHaveLength(3);
  expect(draftTotals(draft)).toEqual({ onInvoice: 131_500_00, toBank: 123_500_00 });
  expect(itemsTitle(draft, sources, TODAY)).toBe('Items, filled in from your January income');

  const february = withIssued(draft, '2027-02-28', sources);
  expect([february.items.length, february.due]).toEqual([2, '2027-03-14']);
  // While a date is typed, nothing disappears.
  expect(withIssued(draft, '', sources)).toMatchObject({ items: draft.items, due: draft.due });
  // What the person changed stays.
  const own = { ...draft, items: [{ name: 'Own', amount: '5', reachesBank: true }], ownItems: true, due: '2027-01-31', ownDue: true };
  expect(withIssued(own, '2027-02-28', sources)).toMatchObject({ items: own.items, due: '2027-01-31' });
  expect(itemsTitle(own, sources, TODAY)).toBe('Items');

  const lumen = withClient(own, '2', sources);
  expect(lumen).toMatchObject({ streamId: '', due: '2027-02-03', items: [{ name: '', amount: '', reachesBank: true }] });
  expect(withStream(lumen, 'lumen', sources).items.map(({ amount }) => plain(amount))).toEqual(['22 000']);
  expect(newDraft('id', { clients: [], streams }, TODAY)).toMatchObject({ clientId: '', items: [{ name: '' }] });
});

test('only a complete invoice can be issued', () => {
  const draft = newDraft('id', sources, TODAY);
  const { ready, problems } = readInvoice(draft, sources);
  expect(problems).toEqual({ items: [{}, {}, {}] });
  expect(ready!.invoice).toMatchObject({ id: 'id', clientId: '3', issuedOn: TODAY, dueOn: '2027-01-18' });
  // Fakturoid gets no word about what reaches the bank.
  expect(ready!.invoice.lines[0]).toEqual({ name: ready!.items[0]!.name, minor: ready!.items[0]!.minor });
  const line = { name: 'Pay', amount: '100', reachesBank: true };
  const wrong = (more: object) => readInvoice({ ...draft, ...more }, sources);
  expect(wrong({ clientId: '9' }).problems.client).toBeDefined();
  expect(wrong({ issued: '2027-02-30' }).problems.issued).toBeDefined();
  expect(wrong({ due: '2027-01-03' }).problems.due).toBe('It can’t be before the issue date');
  expect(wrong({ items: [line, { ...line, name: ' ', amount: 'x' }] }).problems.items).toEqual([{}, { name: 'Enter a name', amount: 'Such as 1 500' }]);
  expect(wrong({ items: [line, { ...line, amount: '−100' }] }).problems.total).toBeDefined();
  for (const more of [{ clientId: '9' }, { issued: '' }, { due: '' }, { items: [{ ...line, amount: '' }] }, { items: [{ ...line, amount: '0' }] }]) expect(wrong(more).ready).toBeUndefined();
});

test('notices an invoice for the same client from the same month', () => {
  const draft = newDraft('id', sources, TODAY);
  const january = invoice('7', { issuedOn: '2027-01-02' });
  expect(earlierInvoice(draft, [...all, january])).toBe(january);
  expect(earlierInvoice(draft, [...all, { ...january, status: 'cancelled' }, { ...january, clientId: '2' }])).toBeUndefined();
});
