import { describe, expect, test } from 'vitest';

import { averageReturn, goalStatus, investedAt, investingOf, monthlyNeeded, paymentDates, projectedValue, projectionOf, yearlyRate, type InvestmentPlan } from './index';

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

describe('the whole projection', () => {
  const split = [{ name: 'World', share: 75, yearlyReturn: 0.1 }, { name: 'Bonds', share: 25, yearlyReturn: 0.02 }];
  const auto = { monthly: 1_000_00, day: 20, goal: 300_000_00, until, split };

  test('ends at the same numbers as the lines, and starts at today’s value', () => {
    const { points, ...result } = projectionOf(auto, 20_000_00, today)!;
    expect(result.rate).toBeCloseTo(0.08, 10);
    expect(result.paid).toBe(155_000_00);
    expect(result.value).toBe(projectedValue(plan, result.rate));
    expect(points).toHaveLength(61);
    expect(points[0]).toEqual({ value: 20_000_00, paid: 20_000_00, low: 20_000_00, high: 20_000_00 });
    expect(points.at(-1)).toMatchObject({ value: result.value, paid: result.paid, low: result.careful });
    expect(points.every(({ paid }, i) => i === 0 || paid >= points[i - 1]!.paid)).toBe(true);
    expect([result.status, result.difference]).toEqual([result.value >= auto.goal ? 'on_track' : result.value >= auto.goal * 0.9 ? 'close' : 'behind', Math.abs(auto.goal - result.value)]);
  });

  test('nothing to project', () => {
    expect(projectionOf({ ...auto, until: today }, 1, today)).toBeUndefined();
    expect(projectionOf({ ...auto, split: [] }, 1, today)).toBeUndefined();
    // The goal is tomorrow, before the next payment.
    expect(projectionOf({ ...auto, until: '2026-12-28' }, 1_00, today)).toMatchObject({ needed: undefined, paid: 1_00, status: 'behind' });
  });
});

describe('in the plan', () => {
  const auto = { currency: 'EUR', monthly: 100_00, day: 20, goal: 1, until: '2027-03-20', split: [{ name: 'World', share: 100, yearlyReturn: 0.1 }] };

  test('what it is worth at the end of a month', () => {
    expect(investedAt(auto, 1_000_00, today, '2026-11')).toBeUndefined();
    expect(investedAt(auto, 1_000_00, today, '2026-12')).toMatchObject({ paid: 1_000_00 });
    // Two payments before the goal date, and none after it. The value still grows.
    expect(investedAt(auto, 1_000_00, today, '2027-06')!.paid).toBe(1_200_00);
    expect(investedAt(auto, 1_000_00, today, '2027-06')!.value).toBeGreaterThan(investedAt(auto, 1_000_00, today, '2027-05')!.value);
  });

  test('without a plan only today’s value is known', () => {
    expect(investedAt(undefined, 5, today, '2026-12')).toEqual({ value: 5, paid: 5 });
    expect(investedAt(undefined, 5, today, '2027-01')).toBeUndefined();
  });

  test('takes money until the last payment before the goal date', () => {
    expect(investingOf(auto, '2027-01')).toMatchObject({ amount: { minor: 100_00, currency: 'EUR' }, schedule: { from: '2027-01', to: '2027-02' } });
    expect(investingOf({ ...auto, until: '2027-03-21' }, '2027-01')).toMatchObject({ schedule: { to: '2027-03' } });
    expect(investingOf(auto, '2027-03')).toBeUndefined();
  });
});
