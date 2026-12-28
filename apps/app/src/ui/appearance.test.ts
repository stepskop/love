import { expect, test } from 'vitest';

import { DEFAULT_APPEARANCE, toAppearance } from './appearance';

test('what was saved is used again, and what is unknown becomes the default', () => {
  expect(toAppearance({ mode: 'dark', accent: 'violet' })).toEqual({ mode: 'dark', accent: 'violet' });
  expect(toAppearance({ mode: 'sepia', accent: 'violet' })).toEqual({ mode: 'system', accent: 'violet' });
  expect(toAppearance({ mode: 'light', accent: 'toString' })).toEqual({ mode: 'light', accent: 'blue' });
  for (const nothing of [null, undefined, 'dark', 3, []]) expect(toAppearance(nothing)).toEqual(DEFAULT_APPEARANCE);
});
