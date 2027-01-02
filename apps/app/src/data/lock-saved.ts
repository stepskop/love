import 'expo-sqlite/localStorage/install'; // Phones get the same localStorage as browsers.

import type { LockParts } from './lock';

const KEY = 'lock';

/** Beside the appearance, and like it known before the data is open. The PIN isn't here but in the secure storage. */
export const savedLock: LockParts['saved'] = {
  read: () => localStorage.getItem(KEY),
  write: (text) => (text === undefined ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, text)),
};
