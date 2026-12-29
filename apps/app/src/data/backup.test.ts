import { uuidv7, type Change } from '@love/core';
import { expect, test } from 'vitest';

import { readBackup, toBackup } from './backup';

const id = (n: number) => uuidv7(1_700_000_000_000 + n, new Uint8Array(10));
const change = (more: object = {}): Change => ({ id: id(1), editId: 'e', entity: 'income_item', entityId: id(2), field: 'name', value: 'Příjem', editedAt: 5, deviceId: 'd', ...more });
const now = new Date(2026, 11, 29, 10, 30).getTime();

test('a backup can be read again', () => {
  const { name, text } = toBackup([change()], now);
  expect(name).toBe('love-backup-2026-12-29.json');
  expect(readBackup(text)).toEqual({ savedAt: now, changes: [change()] });
});

test.each<[string, unknown, string]>([
  ['another file', 'hello', 'isn’t a backup of Love'],
  ['JSON of another app', { changes: [] }, 'isn’t a backup of Love'],
  ['nothing', null, 'isn’t a backup of Love'],
  ['a newer version', { app: 'Love', version: 2, savedAt: new Date(now), changes: [change()] }, 'Update the app'],
  ['an empty backup', { app: 'Love', version: 1, savedAt: new Date(now), changes: [] }, 'empty'],
  ['a backup without a time', { app: 'Love', version: 1, changes: [change()] }, 'damaged'],
  ...[{ id: 'x' }, { value: undefined }, { editedAt: 1.5 }, { field: '' }, { entity: 'x'.repeat(65) }, { value: 'a\u0000' }, { value: 'x'.repeat(17_000) }].map(
    (more): [string, unknown, string] => [`a damaged change: ${Object.keys(more)[0]}`, { app: 'Love', version: 1, savedAt: new Date(now), changes: [change(), change(more)] }, 'damaged'],
  ),
])('refuses %s', (_, file, message) => {
  expect(() => readBackup(typeof file === 'string' ? file : JSON.stringify(file))).toThrow(message);
});
