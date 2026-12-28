import { describe, expect, test } from 'vitest';

import { formatMoney, parseMoney, uuidv7 } from './index';

describe('money', () => {
  test.each([
    ['72 369', 7236900],
    ['72\u00a0369,5', 7236950],
    ['0.07', 7],
    ['-120,00', -12000],
    ['−1', -100],
    // As a float, 1.005 * 100 is 100.49999999999999, and 4.35 * 100 is 434.99999999999994.
    ['4,35', 435],
  ])('reads %s', (text, minor) => expect(parseMoney(text, 'CZK')).toEqual({ minor, currency: 'CZK' }));

  test.each(['', 'abc', '1,234', '1e5', '1.2.3', '--1', '99999999999999999'])('refuses "%s"', (text) =>
    expect(parseMoney(text, 'CZK')).toBeUndefined(),
  );

  test('writes amounts the way the design does', () => {
    expect(formatMoney({ minor: 7236900, currency: 'CZK' })).toBe('72\u00a0369\u00a0Kč');
    expect(formatMoney({ minor: -966105, currency: 'CZK' })).toBe('−9\u00a0661,05\u00a0Kč');
    expect(formatMoney({ minor: 7, currency: 'CZK' })).toBe('0,07\u00a0Kč');
    expect(formatMoney({ minor: 2050300, currency: 'EUR' })).toBe('€20\u00a0503');
    expect(formatMoney({ minor: -100, currency: 'EUR' })).toBe('−€1');
    expect(formatMoney({ minor: 431400, currency: 'EUR' }, { sign: true })).toBe('+€4\u00a0314');
    expect(formatMoney({ minor: 0, currency: 'CHF' }, { sign: true })).toBe('0\u00a0CHF');
  });
});

test('a UUIDv7 has the right shape and sorts by time', () => {
  const random = new Uint8Array(10).fill(255);
  const early = uuidv7(1_800_000_000_000, random);
  expect(early).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(uuidv7(1_800_000_000_001, new Uint8Array(10)) > early).toBe(true);
});
