import type { AutoInvest, Override } from '@love/core';
import { expect, test } from 'vitest';

import { effectLines, firstCounted, inOrder, monthsFor, overlapping, overrideDetail, overrideName, toOverride, toOverrideDraft } from './overrides';

const auto: AutoInvest = { currency: 'EUR', monthly: 200_00, day: 5, goal: 1, until: '2038-04-08', split: [] };
const pause: Override = { from: '2027-05', to: '2027-07', monthly: 0 };

test('says which months, and how much more or less', () => {
  expect([pause, { from: '2027-12', to: '2027-12' }, { from: '2027-11', to: '2028-01' }, { from: '2028-07' }].map(overrideName)).toEqual([
    'May to July 2027', 'December 2027', 'November 2027 to January 2028', 'From July 2028, no end',
  ]);
  expect([0, 500_00, 50_00, 200_00].map((monthly) => overrideDetail({ from: '2027-05', monthly }, auto))).toEqual(['Paused', '€300 more than usual', '€150 less than usual', 'Same as usual']);
  expect(inOrder([{ from: '2027-12', monthly: 1 }, pause]).map(({ from }) => from)).toEqual(['2027-05', '2027-12']);
});

test('shows what is saved again the same', () => {
  for (const one of [pause, { from: '2027-12', to: '2027-12', monthly: 300_50 }, { from: '2028-07', monthly: 150_00 }]) {
    expect(toOverride(toOverrideDraft(one, auto, '2027-01', '2027-01'), 'EUR', [])).toEqual({ override: one, problems: {} });
  }
});

test('a new one is a pause in the first month that is still free', () => {
  const from = (overrides: Override[], now: string) => toOverrideDraft(undefined, { ...auto, overrides }, '2027-01', now);
  expect(from([], '2026-12')).toEqual({ kind: 'pause', monthly: '', from: '2027-01', to: '2027-01' });
  expect(from([pause], '2027-05').from).toBe('2027-08');
  expect(toOverrideDraft(undefined, { ...auto, from: '2027-04' }, '2027-01', '2027-02').from).toBe('2027-04');
  // One without an end has no month after it.
  expect(from([{ from: '2027-05', monthly: 1 }], '2027-05').from).toBe('2027-06');
});

test('says what is wrong', () => {
  const draft = { kind: 'other', monthly: '300', from: '2027-05', to: '2027-06' } as const;
  expect(toOverride({ ...draft, monthly: 'x' }, 'EUR', []).problems).toEqual({ monthly: 'Enter an amount, such as 200' });
  expect(toOverride({ ...draft, to: '2027-04' }, 'EUR', []).problems.to).toMatch(/^The last month is before the first one/);
  expect(toOverride(draft, 'EUR', [pause]).problems.from).toMatch(/^Another override starts in this month too/);
  // Nothing has to be typed for a pause.
  expect(toOverride({ ...draft, kind: 'pause', monthly: '' }, 'EUR', []).override).toEqual({ from: '2027-05', to: '2027-06', monthly: 0 });
});

test('finds an override with the same months', () => {
  const at = (from: string, to?: string) => overlapping({ from, to, monthly: 1 }, [pause])?.from;
  expect([at('2027-01', '2027-04'), at('2027-01', '2027-05'), at('2027-07'), at('2027-08'), at('2027-01')]).toEqual([undefined, '2027-05', '2027-05', undefined, '2027-05']);
});

test('months to pick, and where free money starts', () => {
  const months = monthsFor('2027-03', '2027-05', '2040-01', '');
  expect([months[0], months.at(-2), months.at(-1)]).toEqual(['2027-03', '2032-12', '2040-01']);
  expect([
    firstCounted({}, undefined, '2026-12-28'),
    firstCounted({ start: { month: '2026-10', minor: 1 } }, undefined, '2026-12-28'),
    firstCounted({ corrections: [{ month: '2026-08', amount: { set: 1 } }] }, undefined, '2026-12-28'),
    firstCounted({ corrections: [{ month: '2026-08', amount: { by: 1 } }] }, undefined, '2026-12-28'),
    firstCounted({}, { ...auto, from: '2026-05' }, '2026-12-28'),
  ]).toEqual(['2027-01', '2026-10', '2026-09', '2027-01', '2026-05']);
});

test('says what an override changes', () => {
  expect(effectLines({ payments: 3, freeMoney: 600_00, projected: { change: -2_100_00, value: 80_400_00 } }, true, 'EUR')).toEqual({
    payments: ['Payments left out', '3'], freeMoney: '€600 more', projected: { change: '€2\u00a0000 less', total: '€80\u00a0000 in total' },
  });
  expect(effectLines({ payments: 0, freeMoney: 0, projected: { change: 0, value: 0 } }, false, 'EUR')).toMatchObject({ payments: ['Payments changed', '0'], freeMoney: 'No change', projected: { change: 'No change' } });
  expect(effectLines({ payments: 1, freeMoney: -100_00 }, false, 'EUR')).toEqual({ payments: ['Payments changed', '1'], freeMoney: '€100 less' });
});
