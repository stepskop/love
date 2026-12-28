import { describe, expect, test } from 'vitest';

import { averageReturn, goalStatus, monthlyNeeded, paymentDates, projectedValue, yearlyRate, type InvestmentPlan } from './index';

const today = '2026-12-27';
const until = '2038-04-08';
const plan: InvestmentPlan = { value: 20_000_00, monthly: 1_000_00, payments: paymentDates(20, today, until), today, until };

describe('projection', () => {
  test('payment dates are after today and before the goal date', () => {
    expect(plan.payments).toHaveLength(135);
    expect(paymentDates(20, '2027-01-20', '2027-03-20')).toEqual(['2027-02-20']);
    expect(paymentDates(5, '2027-01-04', '2027-02-06')).toEqual(['2027-01-05', '2027-02-05']);
  });

  test('without growth it is only the deposits', () => expect(projectedValue(plan, 0)).toBe(155_000_00));

  test('10% a year on one amount', () =>
    // 4 years are exactly 1461 days.
    expect(projectedValue({ value: 100_00, monthly: 0, payments: [], today: '2027-01-01', until: '2031-01-01' }, 0.1)).toBe(146_41));

  test.each([0, 0.0751, 0.1121, 0.1255])('the amount needed reaches the goal, and one cent less doesn’t (%d)', (rate) => {
    const goal = 500_000_00;
    const monthly = monthlyNeeded(plan, goal, rate)!;
    expect(Number.isInteger(monthly)).toBe(true);
    expect(projectedValue({ ...plan, monthly }, rate)).toBeGreaterThanOrEqual(goal);
    expect(projectedValue({ ...plan, monthly: monthly - 1 }, rate)).toBeLessThan(goal);
  });

  test('nothing is needed, or nothing can help', () => {
    expect(monthlyNeeded(plan, 10_000_00, 0)).toBe(0);
    expect(monthlyNeeded({ ...plan, payments: [] }, 500_000_00, 0.05)).toBeUndefined();
  });

  test('average return of a split', () => {
    expect(averageReturn([{ share: 75, yearlyReturn: 0.1 }, { share: 25, yearlyReturn: 0.02 }])).toBeCloseTo(0.08, 10);
    expect(averageReturn([{ share: 100, yearlyReturn: 0.45 }])).toBe(0.2);
    expect(averageReturn([{ share: 90, yearlyReturn: 0.1 }])).toBeUndefined();
  });

  test('status', () => {
    expect([100, 99, 90, 89].map((value) => goalStatus(value, 100))).toEqual(['on_track', 'close', 'close', 'behind']);
  });
});

describe('yearly rate of real purchases', () => {
  const bought = (on: string, amount: number) => ({ on, amount });
  test('grows, halves and counts dividends', () => {
    expect(yearlyRate([bought('2025-01-01', 100)], 110, '2026-01-01')).toBeCloseTo(0.1, 3);
    expect(yearlyRate([bought('2025-01-01', 100)], 50, '2026-01-01')).toBeCloseTo(-0.5, 3);
    expect(yearlyRate([bought('2024-01-01', 100), bought('2025-12-31', -10)], 100, '2026-01-01')).toBeCloseTo(0.0488, 3);
  });

  test('finds a known 8%', () => {
    const flows = paymentDates(2, '2023-01-01', '2026-01-02').map((on) => bought(on, 1000));
    const value = flows.reduce((sum, { on }) => sum + 1000 * 1.08 ** ((Date.parse('2026-01-02') - Date.parse(on)) / 86_400_000 / 365.25), 0);
    expect(yearlyRate(flows, value, '2026-01-02')).toBeCloseTo(0.08, 6);
  });

  test('has no answer without a purchase before today', () => {
    expect(yearlyRate([], 100, today)).toBeUndefined();
    expect(yearlyRate([bought(today, 100)], 100, today)).toBeUndefined();
  });
});
