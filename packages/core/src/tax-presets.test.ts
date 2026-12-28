import { expect, test } from 'vitest';

import { taxPresets, taxTemplates } from './index';

/** Every number in the template, also a fixed amount in whole koruny. */
const calculated = (id: keyof typeof taxTemplates) => JSON.stringify(taxTemplates[id], (key, value: unknown) => (key === 'minor' || key === 'yearlyIncomeLimit' ? Number(value) / 100 : value));

test('the explained numbers are the ones that are calculated with', () => {
  // The part of the text, and how the template has it.
  const same: Record<keyof typeof taxTemplates, [string, string][]> = {
    flat: [['9 661 Kč', '9661'], ['1 500 000 Kč', '1500000'], ['20th', '"dueDay":20']],
    expenses: [
      ['60%', 'income * 40%'], ['1 200 000 Kč', 'income - 1200000'], ['15% and 23%', 'profit * 15%'], ['1 859 868 Kč', 'max(0, profit - 1859868) * 8%'], ['30 840 Kč', '- 30840'],
      ['29.2%', '* 29.2%'], ['55% of profit', 'profit * 55%'], ['5 281 Kč a month', String(5281 * 12)], ['13.5%', '* 13.5%'], ['50% of profit', 'profit * 50%'], ['3 488 Kč a month', String(3488 * 12)],
    ],
    employee: [['15% and 23%', 'income * 15%'], ['154 989 Kč', 'max(0, income - 154989) * 8%'], ['2 570 Kč', '- 2570'], ['7.1%', 'income * 7.1%'], ['4.5%', 'income * 4.5%']],
  };
  for (const { id, numbers } of taxPresets) {
    const text = numbers.map(({ number, why }) => `${number} ${why}`).join(' ');
    for (const [said, used] of same[id]) {
      expect(text).toContain(said);
      expect(calculated(id)).toContain(used);
    }
  }
  expect(6073 + 3488 + 100).toBe(9661);
});

test('every template is explained, with sources', () => {
  expect(taxPresets.map(({ id }) => id)).toEqual(Object.keys(taxTemplates));
  for (const { source } of taxPresets.flatMap(({ numbers }) => numbers)) expect(source.url).toMatch(/^https:\/\//);
});
