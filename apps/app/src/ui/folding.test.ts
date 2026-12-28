import { expect, test } from 'vitest';

import { withGone } from './folding';

const read = (entries: ReturnType<typeof withGone>) => entries.map(({ key, gone }) => (gone ? `(${key})` : key)).join(' ');
const lines = (keys: string) => withGone([], keys.split(' '));

test('the space of a removed line stays where the line was', () => {
  expect(read(withGone(lines('a b c'), ['a', 'c']))).toBe('a (b) c');
  expect(read(withGone(lines('a b c'), ['b', 'c']))).toBe('(a) b c');
  expect(read(withGone(lines('a b c'), ['c']))).toBe('(a) (b) c');
  expect(read(withGone(lines('a b c'), []))).toBe('(a) (b) (c)');
});

test('a line can come back while its space is closing', () => {
  const closing = withGone(lines('a b c'), ['a', 'c']);
  expect(read(withGone(closing, ['a', 'c', 'd']))).toBe('a (b) c d');
  expect(read(withGone(closing, ['a', 'b', 'c']))).toBe('a b c');
});
