import { getRandomBytes } from 'expo-crypto';

import type { DeviceConnection, Opened } from './connection';
import { DeviceData, type DeviceParts } from './device';
import { LocalStore } from './local';
import { AppLock, type Owner } from './lock';
import { savedLock } from './lock-saved';
import type { Sql } from './sql';

/**
 * What the desktop app adds to the web page, in apps/desktop/src/bridge.ts. The browser tests do the
 * same, to test the screens for devices.
 */
export interface Desktop extends Pick<DeviceParts, 'secret' | 'files' | 'send' | 'sendOut'> {
  sql: Sql;
  /** Touch ID and the password of the Mac, or Windows Hello. Without it, Love can't be locked. */
  owner?: Owner;
  /** Gives the title bar the color of the page. */
  paint?(color: string): void;
  /** Only on Windows, where the window has no title bar of its own. Then the page draws one. */
  frame?: Frame;
  /** Only on the Mac, where the page goes up under the buttons of the window. The app moves the window itself. */
  underButtons?: boolean;
}

export interface Frame {
  minimize(): void;
  /** Or back to the size from before. */
  maximize(): void;
  close(): void;
  /** Calls it now and after every change. */
  onMaximized(listener: (maximized: boolean) => void): () => void;
  /** The page doesn't get the mouse there, because Windows needs it for its menu of window layouts. */
  onMaximizeHovered(listener: (hovered: boolean) => void): () => void;
}

declare global {
  interface Window {
    loveDesktop?: Desktop;
  }
}

/** Keeps the data on the computer, the same way as on a phone. */
export async function connectDesktop({ sql, owner, paint, frame, underButtons, ...parts }: Desktop, everyMs: number, show: (opened: Opened) => void): Promise<DeviceConnection> {
  const local = await LocalStore.open(sql, { now: Date.now, randomBytes: getRandomBytes });
  const lock = owner && new AppLock({ owner, secret: parts.secret, now: Date.now, saved: savedLock });
  const device = new DeviceData({ ...parts, local, now: Date.now, lock }, show);
  setInterval(() => device.look(), everyMs);
  window.addEventListener('online', () => device.look());
  return device;
}
