import { expect, test } from 'vitest';

import { sample } from '../../../../../packages/core/src/sample';
import type { PlanData } from '../plan/plan';
import { numbersOf } from './numbers';

const { streams, spending, postponements, taxes } = sample();
const data: PlanData = {
  streams,
  spending,
  postponements: postponements.map((one, i) => ({ ...one, id: String(i) })),
  setups: taxes.map(({ setup }) => setup),
  uses: [{ from: '2027-01', setupId: 'flat' }],
  start: { month: '2027-01', minor: 0 },
  unreadable: { spending: [], setups: [] },
};
const none: PlanData = { ...data, streams: [], spending: [], uses: [], postponements: [] };
const text = (value: string) => value.replaceAll('\u00a0', ' ');

test('the same numbers as on the screens', () => {
  const { freeMoney, spending: regular, taxes: due } = numbersOf(data, 2027, '2026-12-28');
  expect(freeMoney).toEqual({ minor: 96_839_00, currency: 'CZK' });
  expect(regular).toEqual({ minor: 39_000_00, currency: 'CZK' });
  expect(text(due)).toBe('9 661 Kč due 20 Jan 2027');
  expect(text(numbersOf(data, 2027, '2027-02-21').taxes)).toBe('9 661 Kč due 20 Mar');
});

test('no number until there is something to count', () => {
  expect(numbersOf(none, 2027, '2026-12-28')).toEqual({ taxes: 'Not set up' });
  expect(numbersOf({ ...none, streams }, 2027, '2026-12-28')).toMatchObject({ freeMoney: { currency: 'CZK' } });
  expect(numbersOf({ ...none, streams }, 2027, '2026-12-28').spending).toBeUndefined();
  expect(numbersOf({ ...data, start: undefined } as PlanData, 2027, '2026-12-28').freeMoney).toBeUndefined();
});

test('a setup that is missing does not break the navigation', () => {
  expect(numbersOf({ ...data, setups: [] }, 2027, '2026-12-28')).toMatchObject({ freeMoney: {}, taxes: 'Your yearly limit and next payments' });
});
