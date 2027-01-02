import { expect, test } from 'vitest';

import { describeCorrection, toCorrection, toCorrectionDraft } from './corrections';

const plain = (text: string) => text.replace(/\u00a0/g, ' ');

test('the form starts with what is saved, or with the free money of now', () => {
  const now = { freeMoney: 250_000_00 };
  expect(toCorrectionDraft(undefined, now)).toEqual({ kind: 'set', set: '250\u00a0000', by: '', minus: true });
  expect(toCorrectionDraft({ set: -5_50 }, now)).toMatchObject({ kind: 'set', set: '−5,50' });
  expect(toCorrectionDraft({ by: 1_500_00 }, now)).toMatchObject({ kind: 'by', by: '1\u00a0500', minus: false });
  expect(toCorrectionDraft({ by: -1_500_00 }, now)).toMatchObject({ kind: 'by', by: '1\u00a0500', minus: true });
});

test('reads what is typed', () => {
  const draft = { kind: 'set', set: '−1 000', by: '1 500,50', minus: true } as const;
  expect(toCorrection(draft)).toEqual({ amount: { set: -1_000_00 } });
  expect(toCorrection({ ...draft, set: '0' })).toEqual({ amount: { set: 0 } });
  expect(toCorrection({ ...draft, kind: 'by' })).toEqual({ amount: { by: -1_500_50 } });
  expect(toCorrection({ ...draft, kind: 'by', minus: false })).toEqual({ amount: { by: 1_500_50 } });
  expect(toCorrection({ ...draft, set: '' }).problem).toBe('Enter a number, such as 72 369,50');
  expect(toCorrection({ ...draft, kind: 'by', by: '0' }).problem).toBe('Enter an amount above 0, such as 1 500');
});

test('says what a correction does', () => {
  const say = (...args: Parameters<typeof describeCorrection>) => plain(describeCorrection(...args));
  const plan = { planned: 250_000_00, back: false };
  expect(say({ set: 236_000_00 }, 236_000_00, plan, 'April')).toBe('236 000 Kč at the end of April, 14 000 Kč less than planned.');
  expect(say({ by: 1_000_00 }, 251_000_00, plan, 'April')).toBe('251 000 Kč at the end of April, 1 000 Kč more than planned.');
  expect(say({ set: 250_000_00 }, 250_000_00, plan, 'April')).toBe('The same as planned.');
  expect(say({ by: -1_000_00 }, 120_000_00, { planned: 120_000_00, back: true }, 'October 2026')).toBe('Still 120 000 Kč at the end of October 2026. The months before it change.');
  expect(say({ set: 100_000_00 }, 100_000_00, { planned: 120_000_00, back: true }, 'October 2026')).toBe('100 000 Kč at the end of October 2026, 20 000 Kč less than now.');
});
