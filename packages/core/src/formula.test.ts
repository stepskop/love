import { describe, expect, test } from 'vitest';

import { define, evaluate, namesIn, roundHalfAway, toMinor } from './index';

const names = { income: 1000, zero: 0 };

describe('formulas', () => {
  test.each([
    ['2 + 3 * (4 - 1) / -3', -1],
    ['10 - 3 - 2', 5],
    ['100 / 10 / 2', 5],
    ['2 * -3', -6],
    ['5 − 2', 3],
    ['15%', 0.15],
    ['(10 + 5)%', 0.15],
    ['income * 15%', 150],
    ['max(1, income, 3)', 1000],
    ['min(4, 2 + 1)', 3],
    ['round(2.5)', 3],
    ['round(-2.5)', -3],
    ['if(income >= 1000, 1, 2)', 1],
    ['if(income > 1000, 1, 2)', 2],
    ['if(income <= 1000, 1, 2)', 1],
    ['if(income < 1000, 1, 2)', 2],
    // Only the chosen side counts, so dividing by zero can be avoided.
    ['if(zero > 0, income / zero, 7)', 7],
  ])('%s = %d', (source, value) => expect(evaluate(source, names)).toBeCloseTo(value, 10));

  test.each([
    ['', 'The formula is incomplete'],
    ['income *', 'The formula is incomplete'],
    ['max(1, 2', 'Missing )'],
    ['1 + 2)', 'Unexpected )'],
    ['1 $ 2', 'Unexpected $'],
    ['income / zero', 'Cannot divide by zero'],
    ['salary * 2', 'Unknown name: salary'],
    ['constructor', 'Unknown name: constructor'],
    ['__proto__', 'Unknown name: __proto__'],
    ['alert(1)', 'Unknown function: alert'],
    ['income * 1,5', 'Write decimals with a dot, such as 1.5'],
    ['12 500 * 2', 'Write numbers without spaces, such as 12500'],
    ['round(1, 2)', 'Use round with one value, such as round(income)'],
    ['if(1, 2)', 'Use if with three values, such as if(income > 100, 10, 0)'],
    ['('.repeat(5000), 'The formula is too long. Use at most 1000 characters'],
  ])('explains %j', (source, message) => expect(() => evaluate(source, names)).toThrow(message));

  test('lists the names a formula uses', () => {
    expect(namesIn('base * 3 * target + if(base > 100, max(bonus, 2), target)')).toEqual(['base', 'target', 'bonus']);
    expect(namesIn('1200 * 15%')).toEqual([]);
  });

  test('rounds halves away from zero, without the noise of decimals', () => {
    expect(1.005 * 100).toBeLessThan(100.5);
    expect(toMinor(1.005)).toBe(101);
    expect(toMinor(-1.005)).toBe(-101);
    expect(toMinor(0.1 + 0.2)).toBe(30);
    expect(Object.is(roundHalfAway(-0.2), 0)).toBe(true);
  });

  test('a name can be used once, and only with letters a formula can read', () => {
    const own = { income: 1 };
    expect(() => define(own, 'income', 2)).toThrow('already used');
    expect(() => define(own, 'max', 2)).toThrow('already used');
    expect(() => define(own, 'čistý', 2)).toThrow('without accents');
    expect(own).toEqual({ income: 1 });
  });
});
