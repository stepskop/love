import type { Holding } from '@love/connections';
import type { AutoInvest } from '@love/core';
import { expect, test } from 'vitest';

import { addLine, inWhole, partsOf, percentOf, readDate, roundedUp, slicesOf, toAutoInvest, toAutoInvestDraft } from './investments';

const holding = (name: string, value: number): Holding => ({ id: name, ticker: name, name, value, cost: value, gain: 0 });

test('percent with one decimal, and a minus only for a real loss', () => {
  expect([percentOf(1, 3), percentOf(-1, 3), percentOf(-1, 10_000), percentOf(5, 0)]).toEqual(['33.3%', '−33.3%', '0.0%', undefined]);
  expect(inWhole(-1_250_50, 'EUR')).toEqual({ minor: -1_251_00, currency: 'EUR' });
});

test('from the fourth holding on, they share a color and a part of the bar', () => {
  const slices = slicesOf({ holdings: [holding('A', 50), holding('B', 20), holding('C', 15), holding('D', 10), holding('E', 5)] });
  expect(slices.map(({ share }) => share)).toEqual(['50.0%', '20.0%', '15.0%', '10.0%', '5.0%']);
  expect(slices[3]!.color).toBe(slices[4]!.color);
  expect(new Set(slices.map(({ color }) => color)).size).toBe(4);
  expect(partsOf(slices).map(({ name }) => name)).toEqual(['A 50.0%', 'B 20.0%', 'C 15.0%', 'Others 15.0%']);
});

test('nothing breaks without holdings or value', () => {
  expect(partsOf(slicesOf({ holdings: [] }))).toEqual([]);
  expect(slicesOf({ holdings: [holding('A', 0)] })[0]!.share).toBe('0.0%');
});

const DAY = '2026-12-29';
const typed = { monthly: '200', day: '5', from: '2027-04', goal: '100 000', until: '8. 4. 2038', split: [{ name: ' World ', share: '75', yearlyReturn: '8,5' }, { name: 'Bonds', share: '25', yearlyReturn: '−1.25%' }] };

test('reads what was typed, and shows it again the same', () => {
  const { plan } = toAutoInvest(typed, 'EUR', DAY);
  expect(plan).toMatchObject({ currency: 'EUR', monthly: 200_00, day: 5, from: '2027-04', goal: 100_000_00, until: '2038-04-08', split: [{ name: 'World', share: 75 }, { name: 'Bonds', share: 25 }] });
  expect(plan!.split.map(({ yearlyReturn }) => yearlyReturn)).toEqual([expect.closeTo(0.085), expect.closeTo(-0.0125)]);
  expect(toAutoInvest(toAutoInvestDraft({ ...plan!, split: [plan!.split[0]!, { ...plan!.split[1]!, yearlyReturn: -0.0125 }] }, { holdings: [] }, '2027-01', DAY), 'EUR', DAY).plan).toEqual({
    ...plan, split: [expect.objectContaining({ yearlyReturn: expect.closeTo(0.085) }), expect.objectContaining({ yearlyReturn: expect.closeTo(-0.0125) })],
  });
});

test('says what is wrong', () => {
  const wrong = (part: object) => toAutoInvest({ ...typed, ...part }, 'EUR', DAY).problems;
  expect(wrong({ monthly: '-5' }).monthly).toBeDefined();
  expect(wrong({ day: '29' }).day).toBe('Enter a day from 1 to 28');
  expect(wrong({ goal: '0' }).goal).toBeDefined();
  expect(wrong({ until: '29.12.2026' }).until).toBe('Enter a date in the future');
  expect(wrong({ until: '1.1.3027' }).until).toBe('Enter a date before 2087');
  expect(wrong({ from: '2038-05' }).from).toBe('Pick a month before the goal date');
  expect(wrong({ split: [{ ...typed.split[0]!, share: '90' }] }).total).toBe('The split is 90% in total. It has to be 100%.');
  expect(wrong({ split: [{ name: '', share: 'x', yearlyReturn: '-100' }] }).split).toEqual([{ name: expect.any(String), share: expect.any(String), yearlyReturn: expect.any(String) }]);
});

test('dates, new instruments and rounding', () => {
  expect(['8.4.2038', '08/04/2038', '8 4 2038', '30.2.2038', '2038-04-08', '8.4.38'].map(readDate)).toEqual(['2038-04-08', '2038-04-08', '2038-04-08', undefined, undefined, undefined]);
  expect(addLine(typed.split).at(-1)!.share).toBe('');
  expect(addLine(typed.split.slice(0, 1)).at(-1)!.share).toBe('25');
  expect(toAutoInvestDraft(undefined, { holdings: [holding('A', 4), holding('B', 3), holding('C', 2), holding('D', 1)] }, '2027-01', DAY).split.map(({ name }) => name)).toEqual(['A', 'B', 'C']);
  expect([roundedUp(101_00, 'EUR').minor, roundedUp(101_00, 'CZK').minor]).toEqual([110_00, 200_00]);
});

test('a new plan starts now, and an older one without a first month at the start of free money', () => {
  const first = (plan: AutoInvest | undefined, today: string) => toAutoInvestDraft(plan, { holdings: [] }, '2027-01', today).from;
  const { from: _, ...older } = toAutoInvest(typed, 'EUR', DAY).plan!;
  expect([first(undefined, DAY), first(undefined, '2027-04-02'), first(older, '2027-04-02'), first({ ...older, from: '2027-03' }, '2027-04-02')]).toEqual(['2027-01', '2027-04', '2027-01', '2027-03']);
});
