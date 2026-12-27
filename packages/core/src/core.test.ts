import { describe, expect, test } from 'vitest';

import { buildItems, formatMoney, incomeItems, isNewer, nextEditedAt, parseMoney, uuidv7, type Change } from './index';

const change = (part: Partial<Change>): Change => ({
  id: 'a', entity: 'income_rule', entityId: 'item', field: 'name', value: 'x', editedAt: 1, deviceId: 'd', ...part,
});

describe('conflicts', () => {
  test('the newer edit wins, and the id breaks a tie', () => {
    expect(isNewer(change({ id: 'a', editedAt: 2 }), change({ id: 'b', editedAt: 1 }))).toBe(true);
    expect(isNewer(change({ id: 'b' }), change({ id: 'a' }))).toBe(true);
    expect(isNewer(change({ id: 'a' }), change({ id: 'b' }))).toBe(false);
  });

  test('every order of arrival gives the same result', () => {
    const changes = [
      change({ id: 'a', value: 'first', editedAt: 1 }),
      change({ id: 'b', value: 'second', editedAt: 5 }),
      change({ id: 'c', value: 'third', editedAt: 5 }),
      change({ id: 'd', field: 'deleted', value: true, editedAt: 2 }),
    ];
    const orders = permutations(changes).map((order) => buildItems(order, 'income_rule'));
    expect(orders).toHaveLength(24);
    for (const items of orders) expect(items).toEqual(orders[0]);
    expect(orders[0]?.[0]?.fields.name?.map((c) => c.value)).toEqual(['third', 'second', 'first']);
  });

  test('an edit is placed after the value it replaces, even if the clock is behind', () => {
    expect(nextEditedAt(100)).toBe(100);
    expect(nextEditedAt(100, change({ editedAt: 50 }))).toBe(100);
    expect(nextEditedAt(100, change({ editedAt: 500 }))).toBe(501);
  });

  test('values with a wrong shape are ignored', () => {
    const [item] = incomeItems([
      change({ id: 'a', field: 'amount', value: { minor: 100, currency: 'CZK' }, editedAt: 1 }),
      change({ id: 'b', field: 'amount', value: { minor: 1.5, currency: 'CZK' }, editedAt: 2 }),
      change({ id: 'c', field: 'amount', value: null, editedAt: 3 }),
    ]);
    expect(item?.amount).toEqual({ minor: 100, currency: 'CZK' });
  });
});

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
  });
});

test('a UUIDv7 has the right shape and sorts by time', () => {
  const random = new Uint8Array(10).fill(255);
  const early = uuidv7(1_800_000_000_000, random);
  expect(early).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(uuidv7(1_800_000_000_001, new Uint8Array(10)) > early).toBe(true);
});

function permutations<T>(list: T[]): T[][] {
  if (list.length < 2) return [list];
  return list.flatMap((first, i) => permutations(list.toSpliced(i, 1)).map((rest) => [first, ...rest]));
}
