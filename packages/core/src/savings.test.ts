import { describe, expect, test } from 'vitest';

import { calculatePlan, calculateSpending, fromNext, goalReachedIn, groupByYear, isOver, mostToTakeOut, overdrawnIn, putInBy, savedIn, savingsMonths, type Plan, type Savings, type SavingsPlan } from './index';
import { sample } from './sample';

const fund = (more: Partial<Savings> = {}): Savings => ({ id: 'fund', name: 'Emergency fund', currency: 'CZK', opening: 0, goal: 0, plans: [], moves: [], ...more });
const monthly = (minor: number, from = '2027-01', more: Partial<SavingsPlan> = {}): SavingsPlan => ({ id: `from ${from}`, amount: { minor }, schedule: { kind: 'repeat', every: 1, from }, until: 0, ...more });
const move = (month: string, minor: number, fromFreeMoney = true) => ({ id: `${month} ${minor}`, month, minor, fromFreeMoney });
const puts = (savings: Savings, to: string) => savingsMonths(savings, to).map(({ put }) => put);
const saved = (savings: Savings, to: string) => savingsMonths(savings, to).map((one) => one.saved);

describe('one of the savings', () => {
  test('nothing happens: there is what was there before', () => {
    expect(savingsMonths(fund({ opening: 500 }), '2030-01')).toEqual([]);
    expect(savedIn(fund({ opening: 500 }), '2027-01')).toBe(500);
  });

  test('putting in and taking out, a few times and in any order', () => {
    const savings = fund({ opening: 100, moves: [move('2027-06', -50), move('2027-03', 300), move('2027-03', 20)] });
    expect(savingsMonths(savings, '2027-06')).toEqual([
      { month: '2027-03', put: 320, byPlan: {}, saved: 420 },
      { month: '2027-04', put: 0, byPlan: {}, saved: 420 },
      { month: '2027-05', put: 0, byPlan: {}, saved: 420 },
      { month: '2027-06', put: -50, byPlan: {}, saved: 370 },
    ]);
    expect([savedIn(savings, '2027-02'), savedIn(savings, '2027-03'), savedIn(savings, '2028-01')]).toEqual([100, 420, 370]);
  });

  test('interest and mistakes change only what is saved', () => {
    const savings = fund({ moves: [move('2027-01', 100), move('2027-02', 7, false)] });
    expect([puts(savings, '2027-02'), saved(savings, '2027-02')]).toEqual([[100, 0], [100, 107]]);
  });

  test('regularly, with a change of the amount, to a month, and in chosen months', () => {
    const until = monthly(10, '2027-01', { amount: { minor: 10, changes: [{ from: '2027-03', minor: 20 }] }, schedule: { kind: 'repeat', every: 1, from: '2027-01', to: '2027-04' } });
    expect(saved(fund({ plans: [until] }), '2027-06')).toEqual([10, 20, 40, 60, 60, 60]);
    expect(puts(fund({ plans: [{ ...until, schedule: { kind: 'months', months: [2, 5], from: '2027-01' } }] }), '2027-06')).toEqual([0, 10, 0, 0, 20, 0]);
  });
});

describe('until the goal is reached', () => {
  const until = (goal: number, more: Partial<Savings> = {}) => fund({ goal, plans: [monthly(100, '2027-01', { until: goal })], ...more });

  test('the last time puts in only what is missing', () => {
    const savings = until(250);
    expect(puts(savings, '2027-05')).toEqual([100, 100, 50, 0, 0]);
    expect([goalReachedIn(savings, '2027-01'), goalReachedIn(savings, '2027-03'), goalReachedIn(savings, '2027-09')]).toEqual(['2027-03', '2027-03', '2027-09']);
  });

  test('with another end, it goes on', () => {
    const past = fund({ goal: 250, plans: [monthly(100)] });
    expect(puts(past, '2027-04')).toEqual([100, 100, 100, 100]);
    expect(goalReachedIn(past, '2027-01')).toBe('2027-03');
  });

  test('what is put in once gets there sooner, in the same month too', () => {
    expect(puts(until(250, { moves: [move('2027-02', 100)] }), '2027-04')).toEqual([100, 150, 0, 0]);
    expect(puts(until(250, { opening: 300 }), '2027-02')).toEqual([0, 0]);
  });

  test('taking out after the goal doesn’t start it again', () => expect(puts(until(200, { moves: [move('2027-04', -150)] }), '2027-06')).toEqual([100, 100, 0, -150, 0, 0]));

  test('a goal that is never reached', () => {
    expect(goalReachedIn(fund({ goal: 100 }), '2027-01')).toBeUndefined();
    expect(goalReachedIn(fund({ goal: 100, plans: [monthly(10, '2027-01', { schedule: { kind: 'repeat', every: 1, from: '2027-01', to: '2027-03' } })] }), '2027-01')).toBeUndefined();
    expect(goalReachedIn(fund({ opening: 100 }), '2027-01')).toBeUndefined();
  });

  test('another plan after one that is over keeps what was put in', () => {
    const savings = until(250);
    const next = fund({ ...savings, goal: 400, plans: [...savings.plans, monthly(100, '2027-06', { until: 400 })] });
    expect(savingsMonths(next, '2027-05')).toEqual(savingsMonths(savings, '2027-05'));
    expect(puts(next, '2027-08')).toEqual([100, 100, 50, 0, 0, 100, 50, 0]);
    expect([putInBy(next, 'from 2027-01', '2027-08'), putInBy(next, 'from 2027-06', '2027-06'), putInBy(next, 'other', '2027-08')]).toEqual([250, 100, 0]);
  });

  test('a plan is over when it ended or got to its goal', () => {
    const savings = until(250);
    expect(['2026-12', '2027-02', '2027-03', '2027-09'].map((now) => isOver(savings, savings.plans[0]!, now))).toEqual([false, false, true, true]);
    const [ends] = [monthly(100, '2027-01', { schedule: { kind: 'repeat', every: 1, from: '2027-01', to: '2027-04' } })];
    expect(['2027-03', '2027-04'].map((now) => isOver(fund({ plans: [ends!] }), ends!, now))).toEqual([false, true]);
    // Enough was saved before it started, and then taken out.
    const later = fund({ opening: 300, moves: [move('2027-02', -300)], plans: [monthly(100, '2027-03', { until: 250 })] });
    expect(isOver(later, later.plans[0]!, '2027-04')).toBe(false);
  });
});

test('a plan from the next month on', () => {
  const amount = { minor: 10, changes: [{ from: '2027-04', minor: 20 }, { from: '2028-01', minor: 30 }] };
  const from = (schedule: SavingsPlan['schedule'], now = '2027-05') => fromNext({ amount, schedule }, now);
  const rest = { minor: 20, changes: [{ from: '2028-01', minor: 30 }] };
  expect(from({ kind: 'repeat', every: 1, from: '2027-01' })).toEqual({ amount: rest, schedule: { kind: 'repeat', every: 1, from: '2027-06' } });
  expect(from({ kind: 'months', months: [1], from: '2027-01', to: '2030-01' })).toEqual({ amount: rest, schedule: { kind: 'months', months: [1], from: '2027-06', to: '2030-01' } });
  // A yearly one stays in its month, and its amount is the one of that month.
  expect(from({ kind: 'repeat', every: 12, from: '2026-02' })).toEqual({ amount: { minor: 30 }, schedule: { kind: 'repeat', every: 12, from: '2028-02' } });
  expect(from({ kind: 'repeat', every: 1, from: '2027-08' })).toEqual({ amount, schedule: { kind: 'repeat', every: 1, from: '2027-08' } });
  expect(fromNext({ amount: { minor: 5 }, schedule: { kind: 'repeat', every: 1, from: '2027-01' } }, '2027-05').amount).toEqual({ minor: 5 });
});

describe('the most that can be taken out', () => {
  const savings = fund({ opening: 100, moves: [move('2027-02', 200), move('2027-04', -250)] });
  test('not what a later month needs', () => {
    expect(['2027-01', '2027-02', '2027-03', '2027-04', '2027-09'].map((month) => mostToTakeOut(savings, month, '2027-03'))).toEqual([50, 50, 50, 50, 50]);
    expect(mostToTakeOut(fund({ opening: 100 }), '2027-01', '2027-03')).toBe(100);
  });
  test('what is put in later doesn’t help an earlier month', () => expect(mostToTakeOut(fund({ opening: 10, moves: [move('2027-03', 90)] }), '2027-02', '2027-05')).toBe(10));
  test('with money that two devices took out at once, it is 0 and not less', () => expect(mostToTakeOut(fund({ opening: 10, moves: [move('2027-01', -10), move('2027-01', -10)] }), '2027-01', '2027-01')).toBe(0));
});

describe('changing an earlier payment', () => {
  const before = fund({ opening: 10, moves: [move('2027-02', 200), move('2027-04', -150)] });
  const without = (moves: Savings['moves'], now = '2027-05') => overdrawnIn(before, { ...before, moves }, now);
  test('the month in which more is taken out than there is', () => {
    expect(without([move('2027-02', 140), move('2027-04', -150)])).toBeUndefined();
    expect(without([move('2027-02', 139), move('2027-04', -150)])).toBe('2027-04');
    expect(without([move('2027-04', -150)])).toBe('2027-04');
    expect(without([move('2027-02', 200)])).toBeUndefined();
  });
  test('also later than today, or before the first payment', () => {
    expect(without([move('2027-04', -150)], '2027-01')).toBe('2027-04');
    expect(without([move('2027-02', 200), move('2027-01', -11)])).toBe('2027-01');
  });
  test('what was below 0 already can be made better', () => {
    const wrong = fund({ moves: [move('2027-01', -50)] });
    expect(overdrawnIn(wrong, fund({ moves: [move('2027-01', -20)] }), '2027-05')).toBeUndefined();
    expect(overdrawnIn(wrong, fund({ moves: [move('2027-01', -60)] }), '2027-05')).toBe('2027-01');
  });
});

describe('savings in the plan', () => {
  const plan = (savings: Savings[], more: Partial<Plan> = {}): Plan => ({ ...sample(), have: { month: '2027-01', minor: 1_000_000_00 }, savings, ...more });
  const savings = [fund({ opening: 90_000_00, moves: [move('2027-02', 30_000_00), move('2027-03', 500_00, false), move('2027-04', -10_000_00)] }), fund({ id: 'car', goal: 9_000_00, plans: [monthly(4_000_00, '2027-02', { until: 9_000_00 })] })];

  test('what is put in is taken off free money, and what is taken out comes back', () => {
    const without = calculatePlan(plan([]), '2027-05').months;
    const { months } = calculatePlan(plan(savings), '2027-05');
    expect(months.map((month) => month.savings)).toEqual([0, 34_000_00, 4_000_00, -9_000_00, 0]);
    expect(months.map(({ freeMoney }, i) => without[i]!.freeMoney - freeMoney)).toEqual([0, 34_000_00, 38_000_00, 29_000_00, 29_000_00]);
    for (const { toBank, taxes, regularSpending, oneTimeSpending, investing, savings, correction, added } of months) expect(added).toBe(toBank - taxes - regularSpending - oneTimeSpending - investing - savings + correction);
  });

  test('a year adds them up', () => {
    const { months } = calculatePlan(plan(savings), '2028-12');
    expect(groupByYear(months).map((year) => year.savings)).toEqual([29_000_00, 0]);
  });

  test('the same in every range, also from before the first known month', () => {
    const all = calculatePlan(plan(savings, { start: '2026-01' }), '2027-12').months;
    expect(calculatePlan(plan(savings, { start: '2027-03' }), '2027-06').months).toEqual(all.slice(14, 18));
    const earlier = calculatePlan(plan([fund({ moves: [move('2026-11', 50_00)] })], { start: '2026-10' }), '2027-01').months;
    const usual = calculatePlan(plan([], { start: '2026-10' }), '2027-01').months;
    // The amount in January is known, so there was more before.
    expect(earlier.map(({ freeMoney }, i) => freeMoney - usual[i]!.freeMoney)).toEqual([50_00, 0, 0, 0]);
  });

  test('a correction that sets free money stays', () => {
    const { months } = calculatePlan(plan(savings, { corrections: [{ month: '2027-03', amount: { set: 5_00 } }] }), '2027-04');
    expect(months[2]!.freeMoney).toBe(5_00);
  });

  test('another currency', () => expect(calculatePlan(plan([fund({ currency: 'EUR', moves: [move('2027-01', 100)] })], { rates: { EUR: 24 } }), '2027-01').months[0]!.savings).toBe(2400));

  test('expenses and their averages don’t change', () => expect(calculateSpending(plan(savings), 2027)).toEqual(calculateSpending(plan([]), 2027)));
});
