import { SETTINGS_ID, taxTemplates, type SpendingItem, type Stored, type TaxSetup } from '@love/core';
import { expect, test } from 'vitest';

import { rulesOf } from '../taxes/taxes';
import { attempt, averageOf, toPlanData, toSavings } from './plan';

const flat: TaxSetup = { id: 'flat', ...taxTemplates.flat };
const saved = { id: 'flat', name: flat.name, currency: 'CZK', taxes: rulesOf(flat) };
const rent: SpendingItem = { id: 'rent', name: 'Rent', group: 'Home', currency: 'CZK', amount: { minor: 20_000_00 }, schedule: { kind: 'repeat', every: 1, from: '2027-01' }, oneTime: false };
const pay = { id: 'pay', name: 'Pay', amount: { minor: 50_000_00 }, schedule: rent.schedule, reachesBank: true };
const streams = [{ id: 's', name: 'Northwind', currency: 'CZK', paidAfter: 0, items: [pay] }];
const uses = [{ from: '2027-01', setupId: 'flat' }];

test('what is from a newer version is named, not dropped in silence', () => {
  // Items from before January 2027 don't say what they are, and are regular.
  const spending = [{ ...rent, oneTime: undefined }, { ...rent, id: 'newer', group: undefined }, { ...rent, id: 'euro', currency: 'EUR' }] as Stored<'spending_item'>[];
  const setups = [saved, { ...saved, id: 'newer', taxes: undefined }];
  expect(toPlanData(streams, spending, setups, [{ id: SETTINGS_ID, start: undefined, autoInvest: undefined, taxSetups: uses }], [])).toEqual({
    streams,
    spending: [rent],
    setups: [flat],
    uses,
    postponements: [],
    unreadable: { spending: [{ id: 'newer', name: 'Rent' }, { id: 'euro', name: 'Rent' }], setups: [{ id: 'newer', name: 'Paušální daň' }] },
  });
  expect(toPlanData([], [], [], [], []).uses).toEqual([]);
});

test('spending takes the taxes in use off the income', () => {
  const data = { streams, spending: [rent], setups: [flat], uses, postponements: [] };
  expect(averageOf(data, 2027)).toMatchObject({ income: 40_339_00, free: 20_339_00 });
  expect(averageOf({ ...data, uses: [] }, 2027).free).toBe(30_000_00);
});

test('a problem in the taxes is said, and spending still counts', () => {
  const { problem, regular } = averageOf({ streams, spending: [rent], setups: [], uses, postponements: [] }, 2027);
  expect([problem, regular]).toEqual(['Taxes: What you use now is missing. Choose how you’re taxed again.', 20_000_00]);
  expect(() => attempt(() => { throw new Error('a mistake in the app'); })).toThrow('a mistake in the app');
});

test('a payment is postponed once, also when two devices did it, and never to an earlier month', () => {
  const move = { id: 'a', itemId: 'pay', month: '2027-12', part: 20_000_00, to: '2028-01' } as const;
  const { postponements } = toPlanData(streams, [], [], [], [move, { ...move, id: 'b', part: 'all' }, { ...move, id: 'c', month: '2027-11', to: '2027-11' }, { ...move, id: 'd', month: '2027-10', part: undefined }]);
  expect(postponements).toEqual([{ ...move, id: 'b', part: 'all' }]);
  expect(averageOf({ streams, spending: [], setups: [], uses: [], postponements }, 2027).income).toBe(45_833_33); // 11 of 12
});

test('savings have their own payments, and only what this version can count', () => {
  const car = { id: 'car', name: 'Car', currency: 'CZK', opening: 5, goal: undefined };
  const move = { id: 'm', savingsId: 'car', month: '2027-02', minor: -3, fromFreeMoney: false };
  const plan = { id: 'p', savingsId: 'car', amount: { minor: 7 }, schedule: rent.schedule, until: undefined };
  expect(toSavings(
    [car, { ...car, id: 'euro', currency: 'EUR' }, { ...car, id: 'unnamed', name: undefined }],
    [move, { ...move, id: 'n', savingsId: 'removed' }, { ...move, id: 'o', minor: undefined }],
    [plan, { ...plan, id: 'q', savingsId: 'removed' }, { ...plan, id: 'r', amount: undefined }],
  )).toEqual([{ id: 'car', name: 'Car', currency: 'CZK', opening: 5, goal: 0, moves: [{ id: 'm', month: '2027-02', minor: -3, fromFreeMoney: false }], plans: [{ id: 'p', amount: { minor: 7 }, schedule: rent.schedule, until: 0 }] }]);
});
