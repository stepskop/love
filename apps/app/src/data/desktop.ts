import { getRandomBytes } from 'expo-crypto';

import type { DeviceConnection, Opened } from './connection';
import { DeviceData, type DeviceParts } from './device';
import { LocalStore } from './local';
import type { Sql } from './sql';

/**
 * What the desktop app adds to the web page. It isn't built yet, see "Desktop" in
 * docs/architecture.md. The browser tests already do the same, to test the screens for devices.
 */
export interface Desktop extends Pick<DeviceParts, 'secret' | 'files' | 'sendOut'> {
  sql: Sql;
}

declare global {
  interface Window {
    loveDesktop?: Desktop;
  }
}

/** Keeps the data on the computer, the same way as on a phone. */
export async function connectDesktop({ sql, ...parts }: Desktop, everyMs: number, show: (opened: Opened) => void): Promise<DeviceConnection> {
  const local = await LocalStore.open(sql, { now: Date.now, randomBytes: getRandomBytes });
  const device = new DeviceData({ ...parts, local, now: Date.now }, show);
  setInterval(() => device.look(), everyMs);
  window.addEventListener('online', () => device.look());
  return device;
}
