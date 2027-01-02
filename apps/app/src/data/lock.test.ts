import { beforeEach, expect, test } from 'vitest';

import { AppLock, isOver, type LockParts } from './lock';

const MINUTE = 60_000;
let now = 0;
let text: string | null = null;
let secrets: Map<string, string>;
const parts = (system: 'iphone' | 'mac' = 'iphone'): LockParts => ({
  owner: { system, look: async () => ({ code: true }), ask: async () => 'yes' },
  secret: { read: async (name) => secrets.get(name) ?? null, write: async (name, secret) => void secrets.set(name, secret), remove: async (name) => void secrets.delete(name) },
  now: () => now,
  saved: { read: () => text, write: (next) => void (text = next ?? null) },
});
beforeEach(() => {
  now = 1_000_000;
  text = null;
  secrets = new Map();
});

test('is off at first, with a time that fits the device', () => {
  expect(new AppLock(parts()).now).toEqual({ on: false, with: 'device', afterMs: MINUTE });
  expect(new AppLock(parts('mac')).now.afterMs).toBe(15 * MINUTE);
  text = 'broken';
  expect(new AppLock(parts()).now.on).toBe(false);
});

test('“only when Love starts” is still that after starting again', async () => {
  await new AppLock(parts()).change({ on: true, with: 'device' });
  expect(new AppLock(parts()).now).toMatchObject({ on: true, afterMs: undefined });
});

test('needs a PIN for a way that uses it, and forgets one that isn’t used', async () => {
  const lock = new AppLock(parts());
  await expect(lock.change({ on: true, with: 'pin' })).rejects.toThrow('Choose a PIN first.');
  expect(lock.now.on).toBe(false);
  await lock.change({ on: true, with: 'pin' }, '1234');
  await lock.change({ on: true, with: 'either' });
  expect(await lock.hasPin()).toBe(true);
  await lock.change({ on: true, with: 'device' });
  expect(await lock.hasPin()).toBe(false);
  expect(text).not.toContain('1234');
});

test('waits longer after each wrong PIN, and remembers it', async () => {
  const lock = new AppLock(parts());
  await lock.change({ on: true, with: 'pin' }, '1234');
  for (const left of [4, 3, 2, 1]) expect(await lock.tryPin('0000')).toEqual({ kind: 'wrong', left });
  expect(await lock.tryPin('0000')).toEqual({ kind: 'wait', ms: MINUTE });
  // The right one doesn't help now, and starting again doesn't either.
  expect(await new AppLock(parts()).tryPin('1234')).toEqual({ kind: 'wait', ms: MINUTE });
  now += MINUTE;
  expect(await lock.tryPin('0000')).toEqual({ kind: 'wait', ms: 5 * MINUTE });
  now += 5 * MINUTE;
  expect(await lock.tryPin('0000')).toEqual({ kind: 'wait', ms: 15 * MINUTE });
  now += 15 * MINUTE;
  for (let i = 0; i < 2; i++) {
    expect(await lock.tryPin('0000')).toEqual({ kind: 'wait', ms: 60 * MINUTE });
    now += 60 * MINUTE;
  }
  expect(await lock.tryPin('1234')).toEqual({ kind: 'right' });
  expect(await lock.tryPin('0000')).toEqual({ kind: 'wrong', left: 4 });
});

test('a clock that was set back never waits longer than the longest wait', async () => {
  const lock = new AppLock(parts());
  await lock.change({ on: true, with: 'pin' }, '1234');
  for (let i = 0; i < 5; i++) await lock.tryPin('0000');
  now -= 1_000 * MINUTE;
  expect(lock.waitMs()).toBe(60 * MINUTE);
});

test('the setup asks until it is answered, and deleting the data forgets everything', async () => {
  const lock = new AppLock(parts());
  lock.askInSetup();
  expect(new AppLock(parts()).now.toAsk).toBe(true);
  await lock.change({ on: true, with: 'pin' }, '1234');
  expect(lock.now.toAsk).toBeUndefined();
  await lock.forget();
  expect(new AppLock(parts()).now).toEqual({ on: false, with: 'device', afterMs: MINUTE });
  expect(secrets.size).toBe(0);
});

test('is over after the time, or when the clock went back', () => {
  expect(isOver(0, MINUTE - 1, MINUTE)).toBe(false);
  expect(isOver(0, MINUTE, MINUTE)).toBe(true);
  expect(isOver(5, 5, 0)).toBe(true);
  expect(isOver(10, 5, MINUTE)).toBe(true);
  expect(isOver(0, 1e12, undefined)).toBe(false);
});
