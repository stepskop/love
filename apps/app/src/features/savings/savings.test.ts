import type { Savings, SavingsPlan } from '@love/core';
import { describe, expect, test } from 'vitest';

import { describeMove, describePlan, describeSavings, isChanged, readSavings, toSavingsDraft, type SavingsDraft } from './savings';

const NOW = '2027-04';
const ids = { savings: 'new', move: 'move', plan: 'plan 2' };
const plan = (more: Partial<SavingsPlan> = {}): SavingsPlan => ({ id: 'plan', amount: { minor: 3_000_00 }, schedule: { kind: 'repeat', every: 1, from: '2027-02' }, until: 90_000_00, ...more });
const car = (more: Partial<Savings> = {}): Savings => ({ id: 'car', name: 'New car', currency: 'CZK', opening: 9_000_00, goal: 90_000_00, plans: [], moves: [], ...more });

/** Spaces in amounts are hard ones. */
const plain = (text: string) => text.replaceAll('\u00a0', ' ');
function typing(before: Savings | undefined, part: Partial<Omit<SavingsDraft, 'plan'>> & { plan?: Partial<SavingsDraft['plan']> }) {
  const first = toSavingsDraft(before, 2027, NOW);
  const draft: SavingsDraft = { ...first, ...part, plan: { ...first.plan, ...part.plan } };
  const read = readSavings(draft, before, ids, NOW);
  return { ...read, draft, changed: isChanged(draft, first), move: plain(describeMove(draft, read.after, NOW)), text: plain(describePlan(draft, read, before, NOW)) };
}

describe('new savings', () => {
  test('a name is enough', () => {
    const { edits, changed, text } = typing(undefined, { name: ' Trip ' });
    expect(edits).toEqual([{ kind: 'savings', id: 'new', fields: { name: 'Trip', currency: 'CZK', opening: 0, goal: 0 } }]);
    expect([changed, text]).toEqual([true, '']);
    const empty = typing(undefined, {});
    expect([empty.changed, empty.edits, empty.problems.name]).toEqual([false, undefined, 'Enter a name']);
  });

  test('with a goal, every month from the next one until it is reached', () => {
    const { edits, text } = typing(undefined, { name: 'Car', have: '18 000', goal: '90 000', regular: true, plan: { amounts: [{ text: '3000', from: '2027-05' }, { text: '9000', from: '2028-05' }] } });
    expect(edits).toEqual([
      { kind: 'savings', id: 'new', fields: { name: 'Car', currency: 'CZK', opening: 18_000_00, goal: 90_000_00 } },
      { kind: 'savings_plan', id: 'plan 2', fields: { savingsId: 'new', amount: { minor: 3_000_00, changes: [{ from: '2028-05', minor: 9_000_00 }] }, schedule: { kind: 'repeat', every: 1, from: '2027-05' }, until: 90_000_00 } },
    ]);
    expect(text).toBe('Free money goes down by 3 000 Kč every month, from May 2028 by 9 000 Kč. You reach the goal in August 2028.');
  });

  test('what is there today has the earlier payments in it', () => {
    const since = { regular: true, name: 'Car', plan: { amounts: [{ text: '1000', from: '2027-02' }] } };
    expect(typing(undefined, { ...since, have: '18 000' }).edits?.[0]?.fields).toMatchObject({ opening: 15_000_00 });
    expect(typing(undefined, { ...since, have: '18 000', goal: '5 000' }).edits?.[0]?.fields).toMatchObject({ opening: 18_000_00 });
    const { edits, after, text } = typing(undefined, since);
    expect(edits?.[0]?.fields).toMatchObject({ opening: 0 });
    expect(describeSavings(after, NOW).saved).toBe(3_000_00);
    expect(text).toBe('Free money goes down by 1 000 Kč every month. 3 000 Kč put in this way so far.');
  });

  test('wrong amounts', () => {
    const { edits, problems, text } = typing(undefined, { name: 'Car', have: 'a lot', goal: '-5', regular: true });
    expect(edits).toBeUndefined();
    expect(problems).toMatchObject({ have: 'Enter a number, such as 72 369,50', goal: 'Enter it without a minus', plan: { amounts: [{ text: 'Enter a number, such as 72 369,50' }] } });
    expect(text).toBe('Each time, it is taken off free money.');
  });
});

describe('putting in and taking out', () => {
  test('moves from and to free money', () => {
    expect(typing(car(), {})).toMatchObject({ edits: [], changed: false, move: 'It moves from or to your free money in April.' });
    const put = typing(car(), { move: '1 500,50' });
    expect(put.edits).toEqual([{ kind: 'savings_move', id: 'move', fields: { savingsId: 'car', month: NOW, minor: 1_500_50, fromFreeMoney: true } }]);
    expect([put.changed, put.move]).toEqual([true, 'Free money in April goes down by 1 500,50 Kč. 10 500,50 Kč saved.']);
    const out = typing(car(), { move: '9 000', out: true, month: '2028-01' });
    expect(out.edits).toMatchObject([{ fields: { month: '2028-01', minor: -9_000_00 } }]);
    expect(out.move).toBe('Free money in January 2028 goes up by 9 000 Kč.');
  });

  test('never more than what is there', () => {
    const { edits, problems } = typing(car(), { move: '9 001', out: true });
    expect(edits).toBeUndefined();
    expect(plain(problems.move!)).toBe('There is only 9 000 Kč to take out.');
    expect(typing(car(), { move: 'x' }).problems.move).toBe('Enter a number, such as 72 369,50');
  });

  test('setting the amount leaves free money as it is', () => {
    const { edits, changed } = typing(car(), { mode: 'set', have: '9 100' });
    expect(edits).toEqual([{ kind: 'savings_move', id: 'move', fields: { savingsId: 'car', month: NOW, minor: 100_00, fromFreeMoney: false } }]);
    expect(changed).toBe(true);
    // Only looking at it, or going back to the other way, is no change.
    expect(typing(car(), { mode: 'set' })).toMatchObject({ edits: [], changed: false });
    expect(typing(car(), { mode: 'move', have: '5' })).toMatchObject({ edits: [], changed: false });
  });
});

describe('the regular part', () => {
  test('only what was changed is saved', () => {
    const before = car({ plans: [plan()] });
    expect(typing(before, {})).toMatchObject({ edits: [], changed: false });
    expect(typing(before, { name: 'Car' }).edits).toEqual([{ kind: 'savings', id: 'car', fields: { name: 'Car' } }]);
    expect(typing(before, { plan: { amounts: [{ text: '3000', from: '2027-02' }, { text: '5000', from: '2027-06' }] } }).edits).toEqual([
      { kind: 'savings_plan', id: 'plan', fields: { amount: { minor: 3_000_00, changes: [{ from: '2027-06', minor: 5_000_00 }] } } },
    ]);
  });

  test('stopping it keeps what was put in', () => {
    const { edits, text } = typing(car({ plans: [plan()] }), { regular: false });
    expect(edits).toEqual([{ kind: 'savings_plan', id: 'plan', fields: { schedule: { kind: 'repeat', every: 1, from: '2027-02', to: NOW } } }]);
    expect(text).toBe('Nothing more is put in from May 2027. The 9 000 Kč put in so far stays.');
    expect(typing(car({ plans: [plan({ schedule: { kind: 'repeat', every: 1, from: '2027-05' } })] }), { regular: false }).edits).toEqual([{ kind: 'savings_plan', id: 'plan', deleted: true }]);
  });

  test('a higher goal changes the same plan, and one that was passed starts another', () => {
    const before = car({ plans: [plan()] });
    expect(typing(before, { goal: '100 000' }).edits).toEqual([
      { kind: 'savings', id: 'car', fields: { goal: 100_000_00 } },
      { kind: 'savings_plan', id: 'plan', fields: { until: 100_000_00 } },
    ]);
    // 18 000 is there now, and 15 000 was there in March.
    const lower = typing(before, { goal: '15 000' });
    expect(lower.edits).toEqual([
      { kind: 'savings', id: 'car', fields: { goal: 15_000_00 } },
      { kind: 'savings_plan', id: 'plan', fields: { schedule: { kind: 'repeat', every: 1, from: '2027-02', to: NOW } } },
    ]);
    expect(describeSavings(lower.after, NOW)).toMatchObject({ saved: 18_000_00, text: 'Goal reached' });
    const again = typing(before, { goal: '15 000', move: '6 000', out: true });
    expect(again.edits?.at(-1)).toEqual({ kind: 'savings_plan', id: 'plan 2', fields: { savingsId: 'car', amount: { minor: 3_000_00 }, schedule: { kind: 'repeat', every: 1, from: '2027-05' }, until: 15_000_00 } });
  });

  test('after it is over, another one can start', () => {
    const before = car({ goal: 15_000_00, plans: [plan({ until: 15_000_00 })] });
    expect(toSavingsDraft(before, 2027, NOW)).toMatchObject({ regular: false, goal: '15\u00a0000' });
    const { edits } = typing(before, { goal: '', regular: true, plan: { amounts: [{ text: '100', from: '2027-05' }] } });
    expect(edits).toMatchObject([{ fields: { goal: 0 } }, { kind: 'savings_plan', id: 'plan 2', fields: { until: 0 } }]);
  });

  test('an end in a month, or none, doesn’t wait for the goal', () => {
    const before = car({ plans: [plan()] });
    expect(typing(before, { untilGoal: false }).edits).toEqual([{ kind: 'savings_plan', id: 'plan', fields: { until: 0 } }]);
    const { edits, text } = typing(before, { plan: { to: '2027-12' } });
    expect(edits).toEqual([{ kind: 'savings_plan', id: 'plan', fields: { schedule: { kind: 'repeat', every: 1, from: '2027-02', to: '2027-12' }, until: 0 } }]);
    expect(text).toBe('Free money goes down by 3 000 Kč every month. 9 000 Kč put in this way so far. This doesn’t reach the goal.');
  });
});

test('how far it is', () => {
  const text = (savings: Savings) => plain(describeSavings(savings, NOW).text);
  expect(text(car())).toBe('81 000 Kč to go');
  expect(text(car({ plans: [plan()] }))).toBe('72 000 Kč to go, until April 2029');
  expect(text(car({ goal: 0 }))).toBe('No goal');
  expect(text(car({ goal: 0, plans: [plan({ until: 0 })] }))).toBe('3 000 Kč every month');
  expect(text(car({ goal: 0, plans: [plan({ until: 0, schedule: { kind: 'repeat', every: 12, from: '2026-04' } })] }))).toBe('3 000 Kč every April');
  expect(text(car({ goal: 0, plans: [plan({ until: 0, schedule: { kind: 'months', months: [1, 6], from: '2026-04' } })] }))).toBe('3 000 Kč in Jan, Jun');
  expect(describeSavings(car({ opening: 100_000_00 }), NOW)).toMatchObject({ share: 1, text: 'Goal reached' });
});
