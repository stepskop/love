import { describe, expect, test } from 'vitest';

import { averageReturn, goalStatus, investedAt, investedToday, effectOf, investedMonthly, investingOf, monthlyNeeded, paymentDates, paymentsOf, projectedValue, projectionOf, yearlyRate, type InvestmentPlan } from './index';

const today = '2026-12-27';
const until = '2038-04-08';
const plan: InvestmentPlan = { value: 20_000_00, payments: paymentsOf({ monthly: 1_000_00, day: 20 }, today, until), today, until };

describe('projection', () => {
  test('payment dates are after today and before the goal date', () => {
    expect(plan.payments).toHaveLength(135);
    expect(paymentDates(20, '2027-01-20', '2027-03-20')).toEqual(['2027-02-20']);
    expect(paymentDates(5, '2027-01-04', '2027-02-06')).toEqual(['2027-01-05', '2027-02-05']);
  });

  test('without growth it is only the deposits', () => expect(projectedValue(plan, 0)).toBe(155_000_00));

  test('10% a year on one amount', () =>
    // 4 years are exactly 1461 days.
    expect(projectedValue({ value: 100_00, payments: [], today: '2027-01-01', until: '2031-01-01' }, 0.1)).toBe(146_41));

  test.each([0, 0.0751, 0.1121, 0.1255])('the amount needed reaches the goal, and one cent less doesn’t (%d)', (rate) => {
    const goal = 500_000_00;
    const monthly = monthlyNeeded(plan, goal, rate)!;
    expect(Number.isInteger(monthly)).toBe(true);
    const reached = (monthly: number) => projectedValue({ ...plan, payments: plan.payments.map((one) => ({ ...one, amount: monthly })) }, rate);
    expect(reached(monthly)).toBeGreaterThanOrEqual(goal);
    expect(reached(monthly - 1)).toBeLessThan(goal);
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
    expect(investingOf(auto, '2027-01')).toMatchObject([{ amount: { minor: 100_00, currency: 'EUR' }, schedule: { from: '2027-01', to: '2027-02' } }]);
    expect(investingOf({ ...auto, until: '2027-03-21' }, '2027-01')).toMatchObject([{ schedule: { to: '2027-03' } }]);
    expect(investingOf(auto, '2027-03')).toEqual([]);
  });
});

describe('the first month and overrides', () => {
  const pause = { from: '2027-05', to: '2027-07', monthly: 0 };
  const more = { from: '2027-07', monthly: 150_00 };
  const auto = { currency: 'EUR', monthly: 100_00, day: 20, goal: 5_000_00, until: '2028-01-01', split: [{ name: 'World', share: 100, yearlyReturn: 0 }] };
  const amounts = (one: Parameters<typeof investedMonthly>[0], months: string[]) => months.map((month) => investedMonthly(one, month) / 100);

  test('nothing is invested before the first month, except where an override says so', () => {
    expect(amounts({ ...auto, from: '2027-03' }, ['2027-02', '2027-03', '2030-01'])).toEqual([0, 100, 100]);
    expect(amounts({ ...auto, from: '2027-03', overrides: [{ from: '2027-01', to: '2027-01', monthly: 5_00 }] }, ['2027-01', '2027-02'])).toEqual([5, 0]);
  });

  test('of two overrides in one month, the one that starts later counts, in any order', () => {
    for (const overrides of [[pause, more], [more, pause]]) {
      expect(amounts({ ...auto, overrides }, ['2027-04', '2027-05', '2027-06', '2027-07', '2027-08', '2040-01'])).toEqual([100, 0, 0, 150, 150, 150]);
    }
    // The longer one goes on after the shorter one inside it.
    expect(amounts({ ...auto, overrides: [{ from: '2027-01', monthly: 1_00 }, { from: '2027-02', to: '2027-02', monthly: 2_00 }] }, ['2027-01', '2027-02', '2027-03'])).toEqual([1, 2, 1]);
  });

  test('the plan has a part for each amount, and none for a pause', () => {
    const parts = investingOf({ ...auto, from: '2027-02', overrides: [pause, { from: '2027-12', to: '2027-12', monthly: 300_00 }] }, '2027-01');
    expect(parts.map(({ amount, schedule }) => [amount.minor / 100, schedule])).toEqual([
      [100, { kind: 'repeat', every: 1, from: '2027-02', to: '2027-04' }],
      [100, { kind: 'repeat', every: 1, from: '2027-08', to: '2027-11' }],
      [300, { kind: 'repeat', every: 1, from: '2027-12', to: '2027-12' }],
    ]);
  });

  test('the projection has the same payments, and says what is needed in the other months', () => {
    const at = (overrides: { from: string; to?: string; monthly: number }[]) => projectionOf({ ...auto, overrides }, 1_000_00, today)!;
    expect(at([])).toMatchObject({ paid: 2_200_00, overridden: false });
    // 1 000 and 9 usual payments, so 4 000 are missing for 9 months.
    expect(at([pause])).toMatchObject({ paid: 1_900_00, overridden: true, needed: Math.ceil(4_000_00 / 9) });
    expect(at([{ from: '2027-01', monthly: 200_00 }])).toMatchObject({ paid: 3_400_00, needed: undefined });
    expect(at([{ from: '2027-01', monthly: 400_00 }])).toMatchObject({ paid: 5_800_00, needed: 0 });
    expect(at([{ from: '2026-01', to: '2026-12', monthly: 0 }]).overridden).toBe(false);
    expect(investedAt({ ...auto, overrides: [pause] }, 1_000_00, today, '2027-06')!.paid).toBe(1_400_00);
  });

  test('what an override changes', () => {
    expect(effectOf(auto, pause, '2027-01', 1_000_00, today)).toEqual({ payments: 3, freeMoney: 300_00, projected: { change: -300_00, value: 1_900_00 } });
    expect(effectOf(auto, more, '2027-01', 1_000_00, today)).toMatchObject({ payments: 6, freeMoney: -300_00, projected: { change: 300_00 } });
    // July is of the later one already.
    expect(effectOf({ ...auto, overrides: [more] }, pause, '2027-01', 1_000_00, today)).toMatchObject({ payments: 2, freeMoney: 200_00 });
    // There is nothing to pause before the first month.
    expect(effectOf({ ...auto, from: '2027-06' }, pause, '2027-01', 1_000_00, today)).toMatchObject({ payments: 2, freeMoney: 200_00 });
    // Months before the plan aren't counted anywhere.
    expect(effectOf(auto, { from: '2026-10', to: '2027-01', monthly: 0 }, '2027-01', 1_000_00, today)).toMatchObject({ payments: 1, freeMoney: 100_00 });
  });
});

test('a typed amount grows with the plan until today', () => {
  const plan = { monthly: 100_00, day: 5, until: '2040-01-01', split: [{ name: 'World', share: 100, yearlyReturn: 0 }], invested: { minor: 1_000_00, on: '2027-01-05' } };
  // The payment of the day it was typed is in it already, and today's was made.
  expect(['2027-01-01', '2027-01-05', '2027-02-04', '2027-02-05', '2027-04-30'].map((today) => investedToday(plan, today))).toEqual([1_000_00, 1_000_00, 1_000_00, 1_100_00, 1_300_00]);
  expect(investedToday({ ...plan, from: '2027-03', overrides: [{ from: '2027-04', to: '2027-04', monthly: 0 }] }, '2027-05-05')).toBe(1_200_00);
  expect(investedToday({ ...plan, monthly: 0, split: [{ name: 'World', share: 100, yearlyReturn: 0.1 }] }, '2028-01-05')).toBeCloseTo(1_100_00, -2);
  expect(investedToday({ ...plan, until: '2027-02-05' }, '2027-06-01')).toBe(1_000_00);
  expect(investedToday({ ...plan, invested: undefined }, '2027-06-01')).toBe(0);
  // Time alone doesn't change where it leads.
  const growing = { ...plan, goal: 1, split: [{ name: 'World', share: 100, yearlyReturn: 0.08 }] };
  const later = '2028-06-10';
  expect(projectionOf(growing, investedToday(growing, later), later)!.value / projectionOf(growing, 1_000_00, '2027-01-05')!.value).toBeCloseTo(1, 5);
});
