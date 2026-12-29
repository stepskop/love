import { expect, test } from 'vitest';

import { addDays, daysLate, invoiceItems, invoiceTotals } from './index';
import { sample } from './sample';

const northwind = sample().streams.find(({ id }) => id === 'northwind')!;

test('an invoice has what is planned for its month, also what never reaches the bank', () => {
  const january = invoiceItems(northwind, '2027-01');
  expect(january.map(({ name, reachesBank }) => [name, reachesBank])).toContainEqual(['Office rental', false]);
  expect(invoiceTotals(january)).toEqual({ onInvoice: 131_500_00, toBank: 123_500_00 });
  // Without the bonus, which is quarterly.
  expect(invoiceItems(northwind, '2027-02')).toHaveLength(january.length - 1);
  expect(invoiceItems({ items: [] }, '2027-01')).toEqual([]);
});

test('counts days over the end of a month, a year and the change of the clocks', () => {
  expect([addDays('2026-12-25', 14), addDays('2028-02-28', 1), addDays('2027-03-20', 14)]).toEqual(['2027-01-08', '2028-02-29', '2027-04-03']);
  expect([daysLate('2027-01-18', '2027-01-17'), daysLate('2027-01-18', '2027-01-18'), daysLate('2026-12-31', '2027-01-03'), daysLate('2027-03-20', '2027-04-03')]).toEqual([0, 0, 3, 14]);
});
