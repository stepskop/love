import type { IncomeItem, Stored } from '@love/core';
import { expect, test } from 'vitest';

import { amountFor, arrivesIn, describeIncome, describeOnce, onceIn, regularIn, shownIn, toStreams, type Stream } from './income';

const pay: IncomeItem = {
  id: 'pay',
  name: 'Base pay',
  amount: { minor: 95_000_00, changes: [{ from: '2027-07', minor: 105_000_00 }] },
  schedule: { kind: 'repeat', every: 1, from: '2027-01' },
  reachesBank: true,
};
const gig = { ...pay, id: 'gig', name: 'Gig', amount: { minor: 15_000_00 }, schedule: { kind: 'once' as const, month: '2027-05' } };
const stream = (items: IncomeItem[], paidAfter = 1): Stream => ({ id: 's', name: 'Northwind', currency: 'CZK', paidAfter, items, unreadable: [] });

test('an item from a newer version is named, not dropped in silence', () => {
  const stored = { ...pay, streamId: 's' } as Stored<'income_item'>;
  const items = [stored, { ...stored, id: 'newer', name: 'Newer', amount: undefined }, { ...stored, id: 'other', streamId: 'removed' }];
  const [read] = toStreams([{ id: 's', name: 'Northwind', currency: 'CZK', paidAfter: undefined }], items);
  expect(read).toMatchObject({ paidAfter: 0, items: [pay], unreadable: [{ id: 'newer', name: 'Newer' }] });
});

test('a regular item is described for the month in which its money arrives', () => {
  const late = { paidAfter: 1 };
  expect(describeIncome(pay, late, '2027-09')).toBeUndefined();
  expect(describeIncome(pay, late, '2027-07')).toContain('from July 2027');
  expect([amountFor(pay, late, '2027-07'), amountFor(pay, late, '2027-08')]).toEqual([95_000_00, 105_000_00]);
  expect(amountFor(pay, late, '2026-03')).toBe(95_000_00);
  expect(describeIncome({ ...pay, reachesBank: false }, late, '2028-01')).toBe('Invoice only');
  expect(describeIncome({ ...pay, schedule: { ...pay.schedule, to: '2028-06' } as IncomeItem['schedule'], reachesBank: false }, late, '2028-01')).toMatch(/until June 2028, invoice only$/i);
});

test('one-time income is in the month in which it arrives, with its invoice', () => {
  const streams = [stream([pay, gig, { ...gig, id: 'rental', name: 'Rental', amount: { minor: 500 }, reachesBank: false }])];
  const list = (month: string, moves = [] as Parameters<typeof onceIn>[1]) => onceIn(streams, moves, month).map((one) => [one.item.id, one.minor, describeOnce(one, month)]);
  expect(list('2027-05')).toEqual([]);
  expect(list('2027-06')).toEqual([['gig', 15_000_00, 'Northwind, invoice from May'], ['rental', 500, 'Northwind, invoice from May, invoice only']]);
  const moves = [{ itemId: 'gig', month: '2027-05', part: 5_000_00, to: '2028-01' }];
  expect(list('2027-06', moves)[0]![1]).toBe(10_000_00);
  expect(list('2028-01', moves)).toEqual([['gig', 5_000_00, 'Northwind, invoice from May 2027']]);
});

test('the month to show after saving is one in which the money arrives', () => {
  const move = (part: 'all' | number) => [{ itemId: 'gig', month: '2027-05', part, to: '2028-01' }];
  const shown = (moves: Parameters<typeof arrivesIn>[2], picked = '2027-02') => arrivesIn(gig, { paidAfter: 1 }, moves, picked);
  expect(shown([])).toBe('2027-06');
  expect(shown(move('all'))).toBe('2028-01');
  expect(shown(move(5))).toBe('2027-06');
  expect(shown(move(5), '2028-01')).toBe('2028-01');
});

test('what is over shows only in the months before', () => {
  const ended = { ...pay, schedule: { kind: 'repeat' as const, every: 1, from: '2027-01', to: '2027-03' } };
  expect(regularIn(stream([ended, gig]), '2027-04')).toEqual([ended]); // The invoice from March.
  expect(regularIn(stream([ended, gig]), '2027-05')).toEqual([]);
  const shown = (month: string, moves = [] as Parameters<typeof shownIn>[1]) => shownIn([stream([ended, gig])], moves, month).length;
  expect([shown('2027-04'), shown('2027-06'), shown('2027-07')]).toEqual([1, 1, 0]);
  expect(shown('2027-12', [{ itemId: 'gig', month: '2027-05', part: 5, to: '2028-01' }])).toBe(1);
  expect(shownIn([stream([])], [], '2027-07')).toHaveLength(1); // A new one.
});
