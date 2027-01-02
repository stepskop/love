import { spendingShares, type IncomeStream, type Schedule, type SpendingItem } from '@love/core';
import { expect, test } from 'vitest';

import { averageOf, firstPlanned, plannedIn } from '../plan/plan';
import { describeOnce, describeRegular, monthWith, toGroups, toShares } from './spending';

const monthly: Schedule = { kind: 'repeat', every: 1, from: '2027-01' };
const once = (month: string): Schedule => ({ kind: 'once', month });
const item = (name: string, group: string, whole: number, schedule: Schedule = monthly, oneTime = false): SpendingItem => ({ id: name, name, group, currency: 'CZK', amount: { minor: whole * 100 }, schedule, oneTime });
const plain = (text: string | undefined) => text?.replaceAll('\u00a0', ' ');

test('the plan has regular expenses in their groups, without one-time ones', () => {
  const spending = [
    item('Holiday', 'Extras', 36_000, once('2027-07')),
    item('Groceries', 'Everyday', 6_000),
    item('Sofa', 'Home', 2_000, { ...monthly, to: '2027-06' }, true),
    item('Pets', 'Animals', 1_000),
  ];
  expect(toGroups(spending, plannedIn({ spending }, '2027-03'), '2027-03').map(({ name, items, perMonth }) => [name, items.map(({ name }) => name), perMonth / 100])).toEqual([
    ['Home', [], 0],
    ['Everyday', ['Groceries'], 6_000],
    ['Extras', [], 0],
    ['Animals', ['Pets'], 1_000],
  ]);
});

test('what ended is in the plan only until its last month, and what starts later is there but not counted', () => {
  const spending = [item('Old rent', 'Home', 10_000, { ...monthly, to: '2027-02' }), item('Rent', 'Home', 12_000, { ...monthly, from: '2027-03' })];
  const home = (month: string) => {
    const { items, perMonth } = toGroups(spending, plannedIn({ spending }, month), month)[0]!;
    return [...items.map(({ name }) => name), perMonth / 100];
  };
  expect([home('2027-02'), home('2027-03')]).toEqual([['Old rent', 'Rent', 10_000], ['Rent', 12_000]]);
});

test('the shares have every group, also an empty one, and one-time ones at the end', () => {
  const spending = [item('Holiday', 'Extras', 36_000, once('2027-07')), item('Groceries', 'Everyday', 6_000), item('Laptop', 'Home', 24_000, once('2027-04')), item('Pets', 'Animals', 1_000)];
  const shares = toShares(spendingShares({ currency: 'CZK', rates: {}, spending }, 2027)).map(({ name, share }) => [name, Math.round(share * 100)]);
  expect(shares).toEqual([['Home', 0], ['Everyday', 50], ['Extras', 0], ['Animals', 8], ['One-time', 42]]);
});

test('income counts in the month it arrives, without what is only on the invoice', () => {
  const pay = { id: 'pay', name: 'Pay', amount: { minor: 12_000_00 }, schedule: monthly, reachesBank: true };
  const stream: IncomeStream = { id: 's', name: 'Northwind', currency: 'CZK', paidAfter: 1, items: [pay, { ...pay, id: 'rental', reachesBank: false }] };
  const spending = [item('Rent', 'Home', 5_000), item('Laptop', 'Extras', 12_000, once('2027-04'))];
  expect(averageOf({ streams: [stream], spending, setups: [], uses: [], postponements: [] }, 2027)).toEqual({ income: 11_000_00, regular: 5_000_00, oneTime: 1_000_00, free: 5_000_00 });
});

test('a regular expense says when, unless it is simply every month', () => {
  const when = (schedule: Schedule, month = '2027-04', changes?: { from: string; minor: number }[]) => plain(describeRegular({ schedule, amount: { minor: 19_500_00, changes } }, month));
  expect(when(monthly)).toBeUndefined();
  expect([when({ ...monthly, from: '2027-09' }), when({ ...monthly, to: '2027-06' })]).toEqual(['From September 2027', 'Until June 2027']);
  const changes = [{ from: '2028-01', minor: 22_000_00 }, { from: '2027-07', minor: 21_000_00 }];
  expect([when(monthly, '2027-04', changes), when(monthly, '2027-07', changes), when(monthly, '2028-01', changes)]).toEqual(['21 000 Kč from July 2027', '22 000 Kč from January 2028', undefined]);
  const yearly: Schedule = { ...monthly, every: 12, from: '2028-03' };
  expect([when(yearly), when(yearly, '2027-03'), when({ ...yearly, to: '2030-05' }, '2028-01')]).toEqual(['Every March', 'Every March, from 2028', 'Every March, until May 2030']);
  expect(when({ kind: 'months', months: [7, 1], from: '2027-01' })).toBe('Jan, Jul');
  expect([when({ ...monthly, every: 3, from: '2026-11' }), when({ ...monthly, every: 5 })]).toEqual(['Feb, May, Aug, Nov', 'Every 5 months']);
});

test('a one-time expense says when, with the year only where it is another one', () => {
  const when = (schedule: Schedule, year = 2027) => describeOnce({ schedule }, year);
  expect(when(once('2027-04'))).toBe('Once');
  expect([when({ ...monthly, from: '2027-04', to: '2027-07' }), when({ ...monthly, from: '2027-11', to: '2028-02' })]).toEqual(['April to July', 'November to February 2028']);
  expect(when({ kind: 'repeat', every: 12, from: '2027-03', to: '2029-03' })).toBe('Every March, until 2029');
  expect(when({ kind: 'months', months: [1, 7], from: '2027-01', to: '2028-06' })).toBe('Jan, Jul, until June 2028');
});

test('after saving, the page shows a month with the expense', () => {
  const shown = (schedule: Schedule) => monthWith({ schedule }, '2027-04');
  expect(shown(once('2025-01'))).toBe('2025-01');
  expect(shown({ ...monthly, from: '2027-02', to: '2027-06' })).toBe('2027-04');
  expect(shown({ ...monthly, from: '2027-09', to: '2028-06' })).toBe('2027-09');
  expect(shown({ kind: 'months', months: [3], from: '2028-06', to: '2030-06' })).toBe('2029-03');
});

test('Expenses starts with the current month, or the first planned one', () => {
  expect([firstPlanned(2027, '2027-04'), firstPlanned(2028, '2027-12')]).toEqual(['2027-04', '2028-01']);
});
