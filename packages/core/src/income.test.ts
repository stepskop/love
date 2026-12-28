import { describe, expect, test } from 'vitest';

import { incomePayments, monthsBetween, PlanError, type Postponement } from './index';
import { addMonths, dayIn, happensIn } from './index';
import { sample } from './sample';

test('months', () => {
  expect(monthsBetween('2027-11', '2028-02')).toEqual(['2027-11', '2027-12', '2028-01', '2028-02']);
  expect(monthsBetween('2027-02', '2027-01')).toEqual([]);
  expect(addMonths('2027-01', -1)).toBe('2026-12');
  expect(dayIn('2027-02', 31)).toBe('2027-02-28');
  expect(dayIn('2028-02', 31)).toBe('2028-02-29');
  expect(() => addMonths('2027-13', 1)).toThrow('Not a month');
});

test('schedules', () => {
  const when = (schedule: Parameters<typeof happensIn>[0]) => monthsBetween('2026-11', '2028-03').filter((month) => happensIn(schedule, month));
  expect(when({ kind: 'repeat', every: 3, from: '2027-02', to: '2027-08' })).toEqual(['2027-02', '2027-05', '2027-08']);
  expect(when({ kind: 'repeat', every: 12, from: '2026-12' })).toEqual(['2026-12', '2027-12']);
  expect(when({ kind: 'once', month: '2027-06' })).toEqual(['2027-06']);
});

describe('income', () => {
  const { streams, postponements } = sample();
  const paid = (moves: Postponement[], month: string, itemId?: string) =>
    incomePayments(streams, moves, '2027-01', '2027-12')
      .filter((payment) => payment.paidIn === month && (!itemId || payment.itemId === itemId))
      .reduce((sum, payment) => sum + payment.amount.minor, 0);
  const year = (moves: Postponement[]) => monthsBetween('2027-01', '2027-12').map((month) => paid(moves, month) / 100);

  test('the sample year, before and after postponing', () => {
    expect(year([])).toEqual([153500, 125000, 110000, 153500, 125000, 140000, 153500, 125000, 125000, 153500, 125000, 125000]);
    expect(year(postponements)).toEqual([153500, 125000, 110000, 153500, 125000, 140000, 153500, 125000, 125000, 125000, 125000, 22000]);
    expect(paid(postponements, '2028-01')).toBe(131_500_00);
  });

  test('a part of a payment, more parts, and more than there is', () => {
    const move = (part: 'all' | number, to: string) => ({ itemId: 'bonus', month: '2027-10', part, to });
    const parts = [move(10_000_00, '2027-11'), move(5_000_00, '2027-12')];
    expect(['2027-10', '2027-11', '2027-12'].map((month) => paid(parts, month, 'bonus'))).toEqual([13_500_00, 10_000_00, 5_000_00]);
    const tooMuch = [move(20_000_00, '2027-11'), move(20_000_00, '2027-12')];
    expect(['2027-10', '2027-11', '2027-12'].map((month) => paid(tooMuch, month, 'bonus'))).toEqual([0, 20_000_00, 8_500_00]);
    expect(() => paid([move('all', '2027-10')], '2027-10')).toThrow('later month');
  });

  test('a deduction keeps its sign when postponed', () => {
    const moves = [{ itemId: 'unpaid', month: '2027-03', part: 5_000_00, to: '2027-04' }];
    expect(paid(moves, '2027-03', 'unpaid')).toBe(-10_000_00);
    expect(paid(moves, '2027-04', 'unpaid')).toBe(-5_000_00);
  });

  test('base is the fixed monthly pay of that month, without what is only on the invoice', () => {
    const { streams: raised } = sample();
    raised[0]!.items.push({
      id: 'raise',
      name: 'Raise',
      amount: { kind: 'fixed', minor: 5_000_00 },
      schedule: { kind: 'repeat', every: 1, from: '2027-07' },
      reachesBank: true,
    });
    // Repeats, but isn't monthly pay.
    raised[0]!.items.push({
      id: 'thirteenth',
      name: 'Yearly bonus',
      amount: { kind: 'fixed', minor: 50_000_00 },
      schedule: { kind: 'repeat', every: 12, from: '2027-04' },
      reachesBank: true,
    });
    const bonuses = incomePayments(raised, [], '2027-01', '2027-12').filter((payment) => payment.itemId === 'bonus');
    expect(bonuses.map((payment) => payment.amount.minor)).toEqual([28_500_00, 28_500_00, 30_000_00, 30_000_00]);
  });

  test('says which item has a wrong formula', () => {
    const { streams: broken } = sample();
    broken[0]!.items[1]!.amount = { kind: 'formula', expression: 'base * target' };
    let error: unknown;
    try {
      incomePayments(broken, [], '2027-01', '2027-01');
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(PlanError);
    expect(error).toMatchObject({ itemId: 'bonus', message: 'Quarterly bonus: Unknown name: target' });
  });
});
