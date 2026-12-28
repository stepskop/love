import { SETTINGS_ID, taxTemplates, type SpendingItem, type Stored, type TaxSetup } from '@love/core';
import { expect, test } from 'vitest';

import { rulesOf } from '../taxes/taxes';
import { attempt, toPlanData, yearOfSpending } from './plan';

const flat: TaxSetup = { id: 'flat', ...taxTemplates.flat };
const saved = { id: 'flat', name: flat.name, currency: 'CZK', taxes: rulesOf(flat) };
const rent: SpendingItem = { id: 'rent', name: 'Rent', group: 'Home', currency: 'CZK', amount: { minor: 20_000_00 }, schedule: { kind: 'repeat', every: 1, from: '2027-01' } };
const pay = { id: 'pay', name: 'Pay', amount: { minor: 50_000_00 }, schedule: rent.schedule, reachesBank: true };
const streams = [{ id: 's', name: 'Northwind', currency: 'CZK', paidAfter: 0, items: [pay] }];
const uses = [{ from: '2027-01', setupId: 'flat' }];

test('what is from a newer version is named, not dropped in silence', () => {
  const spending = [rent, { ...rent, id: 'newer', group: undefined }, { ...rent, id: 'euro', currency: 'EUR' }] as Stored<'spending_item'>[];
  const setups = [saved, { ...saved, id: 'newer', taxes: undefined }];
  expect(toPlanData(streams, spending, setups, [{ id: SETTINGS_ID, taxSetups: uses }])).toEqual({
    streams,
    spending: [rent],
    setups: [flat],
    uses,
    unreadable: { spending: [{ id: 'newer', name: 'Rent' }, { id: 'euro', name: 'Rent' }], setups: [{ id: 'newer', name: 'Paušální daň' }] },
  });
  expect(toPlanData([], [], [], []).uses).toEqual([]);
});

test('spending takes the taxes in use off the income', () => {
  const data = { streams, spending: [rent], setups: [flat], uses };
  expect(yearOfSpending(data, 2027).perMonth).toMatchObject({ income: 40_339_00, free: 20_339_00 });
  expect(yearOfSpending({ ...data, uses: [] }, 2027).perMonth.free).toBe(30_000_00);
});

test('a problem in the taxes is said, and spending still counts', () => {
  const { problem, total } = yearOfSpending({ streams, spending: [rent], setups: [], uses }, 2027);
  expect([problem, total]).toEqual(['Taxes: The tax setup in use is missing. Choose another one.', 240_000_00]);
  expect(() => attempt(() => { throw new Error('a mistake in the app'); })).toThrow('a mistake in the app');
});
