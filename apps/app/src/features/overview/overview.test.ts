import type { SpendingItem } from '@love/core';
import { expect, test } from 'vitest';

import { sample } from '../../../../../packages/core/src/sample';
import type { PlanData } from '../plan/plan';
import { chosenPeriod, inWholeThousands, onceIn, overviewOf, periodName, spanOf, startOf } from './overview';

const { streams, spending, postponements, taxes } = sample();
const data: PlanData = {
  streams,
  spending,
  postponements: postponements.map((one, i) => ({ ...one, id: String(i) })),
  setups: taxes.map(({ setup }) => setup),
  uses: [{ from: '2027-01', setupId: 'flat' }],
  unreadable: { spending: [], setups: [] },
};
const over = (changes: Partial<PlanData> = {}, span = spanOf('year', 2027, '2026-12')) => overviewOf({ ...data, ...changes }, span, 2027, '2026-12-28');

test('ranges', () => {
  expect(spanOf('year', 2027, '2027-05')).toEqual({ from: '2027-01', to: '2027-12' });
  expect(spanOf('10', 2027, '2027-05')).toEqual({ from: '2027-01', to: '2036-12' });
  expect(spanOf('6', 2027, '2027-05')).toEqual({ from: '2027-05', to: '2027-10' });
  expect(spanOf('6', 2027, '2026-12')).toEqual({ from: '2027-01', to: '2027-06' });
});

test('the year of the design, without investing', () => {
  const { periods, byYear, lowest, runsOut, postponedTo, comingUp } = over();
  expect(periods).toHaveLength(12);
  expect(byYear).toBe(false);
  expect(periods.at(-1)!.freeMoney).toBe(453_928_00 + 12 * 24_470_00);
  expect(lowest!.period).toBe('2027-01');
  expect(runsOut).toBeUndefined();
  expect(postponedTo).toBe('2028-01');
  expect(comingUp).toHaveLength(3);
});

test('from 19 months on it is by year, and the lowest point is still a month', () => {
  expect(over({}, { from: '2027-01', to: '2028-06' }).periods).toHaveLength(18);
  const { periods, byYear, lowest } = over({}, { from: '2027-01', to: '2028-07' });
  expect(byYear).toBe(true);
  expect(periods.map(({ period }) => period)).toEqual(['2027', '2028']);
  expect(lowest!.period).toBe('2027-01');
});

test('free money goes on from the start, also in a range that begins later', () => {
  const start = { month: '2027-01', minor: 50_000_00 };
  const without = over({}, { from: '2027-06', to: '2027-08' }).periods;
  const having = over({ start }, { from: '2027-06', to: '2027-08' }).periods;
  expect(having.map(({ period }) => period)).toEqual(['2027-06', '2027-07', '2027-08']);
  expect(having.map(({ freeMoney }, i) => freeMoney - without[i]!.freeMoney)).toEqual([50_000_00, 50_000_00, 50_000_00]);
  // Months before the start aren't counted.
  const later = over({ start: { month: '2027-04', minor: 1_00 } }).periods;
  expect(later[0]).toMatchObject({ period: '2027-04' });
  expect(later[0]!.freeMoney).toBe(1_00 + later[0]!.added);
  expect(over({ start: { month: '2029-01', minor: 0 } }).periods).toEqual([]);
  expect(startOf({}, 2027)).toEqual({ month: '2027-01', minor: 0 });
});

test('says when free money runs out', () => {
  const car: SpendingItem = { id: 'car', name: 'Car', group: 'Extras', currency: 'CZK', amount: { minor: 400_000_00 }, schedule: { kind: 'once', month: '2027-04' } };
  const { runsOut, lowest } = over({ spending: [...spending, car] }, spanOf('3', 2027, '2026-12'));
  expect(runsOut).toBe('2027-04');
  expect(lowest!.period).toBe('2027-04');
});

test('without the tax setup in use, everything else is still right', () => {
  const { problem, periods } = over({ setups: [] });
  expect(problem).toContain('tax setup');
  expect(periods[0]!.taxes).toBe(0);
  expect(periods[0]!.toBank).toBe(145_500_00);
});

test('the chosen month, the current one, or the first', () => {
  const { periods } = over();
  expect(chosenPeriod(periods, '2027-03', '2027-05')!.period).toBe('2027-03');
  expect(chosenPeriod(periods, '2040-03', '2027-05')!.period).toBe('2027-05');
  expect(chosenPeriod(periods, undefined, '2026-12')!.period).toBe('2027-01');
  expect(chosenPeriod(over({}, spanOf('3', 2027, '2027-05')).periods, '2027-03', '2028-05')!.period).toBe('2028');
  expect(chosenPeriod([], undefined, '2027-01')).toBeUndefined();
});

test('names and thousands', () => {
  expect([periodName('2027-01', 2027), periodName('2028-01', 2027), periodName('2028', 2027)]).toEqual(['January', 'January 2028', '2028']);
  expect([72_369_00, -400_00, -3_200_00, 1_394_500_00, 12_345_678_00].map(inWholeThousands)).toEqual(['72', '0', '−3', '1\u00a0395', '12\u00a0346']);
});

test('one-time spending of a month or a year', () => {
  const names = (period: string, first = '2027-01') => onceIn(spending, period, first).map(({ name }) => name);
  expect(names('2027')).toEqual(['New laptop', 'Summer holiday']);
  expect(names('2027-07')).toEqual(['Summer holiday']);
  expect(names('2027', '2027-05')).toEqual(['Summer holiday']);
  expect(names('2028')).toEqual([]);
});
