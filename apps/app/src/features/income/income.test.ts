import type { IncomeItem, Stored } from '@love/core';
import { expect, test } from 'vitest';

import { yearOfItem } from '../items/items';
import { bestMonths, describeIncome, toStreams, yearTotals } from './income';

const YEAR = 2027;
const pay: IncomeItem = {
  id: 'pay',
  name: 'Base pay',
  amount: { minor: 95_000_00, changes: [{ from: '2027-07', minor: 105_000_00 }] },
  schedule: { kind: 'repeat', every: 1, from: '2027-01' },
  reachesBank: true,
};

test('the year has the invoices for its months, and the money that arrives in them', () => {
  const stream = { id: 's', name: 'Northwind', currency: 'CZK', paidAfter: 1, items: [pay] };
  expect(yearTotals([stream], YEAR)).toEqual({ invoiced: 1_200_000_00, invoiceOnly: 0, toBank: 1_095_000_00, months: yearOfItem(pay, YEAR, 1) }); // Nothing in January.
  expect(yearTotals([stream], YEAR + 1)).toMatchObject({ invoiced: 1_260_000_00, toBank: 1_260_000_00 });
  expect(yearOfItem(pay, YEAR, 1)).toEqual([0, ...Array(6).fill(95_000_00), ...Array(5).fill(105_000_00)]);
});

test('an item from a newer version is named, not dropped in silence', () => {
  const stored = { ...pay, streamId: 's' } as Stored<'income_item'>;
  const items = [stored, { ...stored, id: 'newer', name: 'Newer', amount: undefined }, { ...stored, id: 'other', streamId: 'removed' }];
  const [stream] = toStreams([{ id: 's', name: 'Northwind', currency: 'CZK', paidAfter: undefined, fakturoidClient: undefined }], items);
  expect(stream!.items).toEqual([pay]);
  expect(stream!.unreadable).toEqual([{ id: 'newer', name: 'Newer' }]);
  expect(yearTotals([stream!], YEAR)).toMatchObject({ invoiced: 1_200_000_00, toBank: 1_200_000_00 });
});

test('the list says what is only on the invoice', () => {
  expect(describeIncome(pay, 2028)).toBe('Every month');
  expect(describeIncome({ ...pay, reachesBank: false }, 2028)).toBe('Every month, invoice only');
});

test('what is only on the invoice is told apart, and doesn’t count in any month', () => {
  const rental: IncomeItem = { ...pay, id: 'rental', amount: { minor: 8_000_00, changes: [] }, reachesBank: false };
  const stream = { id: 's', name: 'Northwind', currency: 'CZK', paidAfter: 0, items: [pay, rental] };
  expect(yearTotals([stream], YEAR)).toEqual({ invoiced: 1_296_000_00, invoiceOnly: 96_000_00, toBank: 1_200_000_00, months: yearOfItem(pay, YEAR) });
});

test('the best months are named only when there are a few', () => {
  expect(bestMonths([2, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 1])).toEqual([0, 3, 6, 9]);
  expect(bestMonths([1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2])).toEqual([]);
  expect(bestMonths(Array(12).fill(0))).toEqual([]);
});
