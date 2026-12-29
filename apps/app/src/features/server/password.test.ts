import { expect, test, vi } from 'vitest';

import { suggestPassword, WORDS } from './password';

vi.mock('expo-crypto', () => ({ getRandomBytes: () => new Uint8Array(8) }));

test('every word is as likely as any other', () => {
  expect(WORDS).toHaveLength(512);
  expect(new Set(WORDS).size).toBe(512);
  expect(suggestPassword(() => Uint8Array.from([0, 0, 0, 1, 1, 255, 2, 0]))).toBe([WORDS[0], WORDS[1], WORDS[511], WORDS[0]].join('-'));
});

test('a suggestion is always long enough', () => {
  expect(4 * Math.min(...WORDS.map((word) => word.length)) + 3).toBeGreaterThanOrEqual(12);
});
