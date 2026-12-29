import type { Holding } from '@love/connections';
import { expect, test } from 'vitest';

import { inWhole, partsOf, percentOf, slicesOf } from './investments';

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
