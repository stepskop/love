import { expect, test } from 'vitest';

import { between } from './between';

test('an amount counts in whole crowns and never goes past its new value', () => {
  expect(between(7_236_900, 11_623_800, 0)).toBe(7_236_900);
  expect(between(7_236_900, 11_623_800, 0.333)).toBe(8_697_700);
  expect(between(7_236_900, 11_623_800, 1)).toBe(11_623_800);
  expect(between(-500_000, 500_000, 0.25)).toBe(-250_000);
});

test('with haléře, all steps can have some', () => {
  expect(between(100, 151, 0.5)).toBe(126);
  expect(between(100, 151, 1)).toBe(151);
});
