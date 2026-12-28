import type { IncomeStream, Schedule, SpendingItem, Stored } from '@love/core';
import { expect, test } from 'vitest';

import { average, describeSpending, percent, toSections, toSpending, yearOfSpending } from './spending';

const YEAR = 2027;
const monthly: Schedule = { kind: 'repeat', every: 1, from: '2027-01' };
const once = (month: string): Schedule => ({ kind: 'once', month });
const item = (name: string, group: string, whole: number, schedule: Schedule = monthly): SpendingItem => ({ id: name, name, group, currency: 'CZK', amount: { minor: whole * 100 }, schedule });
const sections = (items: SpendingItem[]) => toSections(items, yearOfSpending(items, [], YEAR), YEAR);

test('items are in their groups, and one-time ones at the end by month', () => {
  const items = [
    item('Holiday', 'Extras', 36_000, once('2027-07')),
    item('Groceries', 'Everyday', 6_000),
    item('Laptop', 'Home', 24_000, once('2027-04')),
    item('Pets', 'Animals', 1_000),
  ];
  expect(sections(items).map(({ group, items, total, share }) => [group, items.map(({ name }) => name), total / 100, percent(share)])).toEqual([
    ['Home', [], 0, '0%'],
    ['Everyday', ['Groceries'], 72_000, '50%'],
    ['Extras', [], 0, '0%'],
    ['Animals', ['Pets'], 12_000, '8%'],
    [undefined, ['Laptop', 'Holiday'], 60_000, '42%'],
  ]);
  expect(sections([]).map(({ share }) => share)).toEqual([0, 0, 0, 0]);
});

test('what ended before the year is apart, and not counted', () => {
  const items = [
    item('Old rent', 'Home', 10_000, { ...monthly, from: '2025-01', to: '2026-12' }),
    item('Rent', 'Home', 12_000, { ...monthly, to: '2027-01' }),
    item('Bike', 'Extras', 9_000, once('2026-05')),
    item('Car', 'Extras', 9_000, once('2028-05')),
  ];
  const [home, , , oneTime] = sections(items);
  expect([home!.items, home!.ended, home!.total].flat()).toEqual([items[1], items[0], 12_000_00]);
  expect([oneTime!.items, oneTime!.ended, oneTime!.total].flat()).toEqual([items[3], items[2], 0]);
});

test('income counts in the month it arrives, without what is only on the invoice', () => {
  const pay = { id: 'pay', name: 'Pay', amount: { minor: 12_000_00 }, schedule: monthly, reachesBank: true };
  const stream: IncomeStream = { id: 's', name: 'Northwind', currency: 'CZK', paidAfter: 1, items: [pay, { ...pay, id: 'rental', reachesBank: false }] };
  const { perMonth } = yearOfSpending([item('Rent', 'Home', 5_000), item('Laptop', 'Extras', 12_000, once('2027-04'))], [stream], YEAR);
  expect(perMonth).toEqual({ income: 11_000_00, regular: 5_000_00, oneTime: 1_000_00, free: 5_000_00 });
});

test('the list says when, unless it is simply every month', () => {
  const when = (schedule: Schedule, changes = {}) => describeSpending({ ...item('Rent', 'Home', 19_500, schedule), amount: { minor: 19_500_00, ...changes } }, YEAR);
  expect(when(monthly)).toBeUndefined();
  expect(when(monthly, { changes: [{ from: '2027-07', minor: 21_000_00 }] })).toBe('Every month, 21\u00a0000\u00a0Kč from Jul');
  expect(when({ ...monthly, every: 12, from: '2026-03' })).toBe('Every March');
  expect([when(once('2027-04')), when(once('2028-04'))]).toEqual(['April', 'April 2028']);
});

test('an item from a newer version is named, not dropped in silence', () => {
  const rent = item('Rent', 'Home', 19_500);
  const stored = [rent, { ...rent, id: 'newer', group: undefined }, { ...rent, id: 'euro', currency: 'EUR' }] as Stored<'spending_item'>[];
  expect(toSpending(stored)).toEqual({ items: [rent], unreadable: [{ id: 'newer', name: 'Rent' }, { id: 'euro', name: 'Rent' }] });
});

test('averages are whole', () => {
  expect([106_547_33, -891_67].map((minor) => average(minor).minor)).toEqual([106_547_00, -892_00]);
});
