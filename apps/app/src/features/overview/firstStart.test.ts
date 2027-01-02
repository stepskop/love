import { expect, test } from 'vitest';

import type { PlanData } from '../plan/plan';
import { allDone, canShow, stepsOf } from './firstStart';

const schedule = { kind: 'once', month: '2027-01' } as const;
const item = { id: 'a', name: 'Pay', amount: { minor: 1 }, schedule };
const job = { id: 's', name: 'Job', currency: 'CZK', paidAfter: 0 };
const none: Parameters<typeof stepsOf>[0] = { streams: [], spending: [] };
const start: PlanData['start'] = { month: '2027-01', minor: 0 };

test('the Overview needs what someone has, and something that comes or goes', () => {
  const pay = { ...none, streams: [{ ...job, items: [{ ...item, reachesBank: true }] }] };
  const rent = { ...none, spending: [{ ...item, group: 'Home', currency: 'CZK' }] };
  const shown = (data: typeof none) => canShow(stepsOf(data));
  expect([none, { ...none, start }, pay, rent, { ...none, start, streams: [{ ...job, items: [] }] }].map(shown)).toEqual([false, false, false, false, false]);
  expect([{ ...pay, start }, { ...rent, start }, { ...pay, corrections: [{ month: '2026-08', amount: { set: 0 } }] }].map(shown)).toEqual([true, true, true]);
  // Spending more or less than planned doesn't say how much there is.
  expect(shown({ ...pay, corrections: [{ month: '2026-08', amount: { by: 5 } }] })).toBe(false);
  expect([allDone(stepsOf({ ...pay, start })), allDone(stepsOf({ ...pay, ...rent, streams: pay.streams, start }))]).toEqual([false, true]);
});
