import 'expo-sqlite/localStorage/install'; // Phones get the same localStorage as browsers.

import { DEFAULT_APPEARANCE, toAppearance, type Appearance } from '../ui/appearance';

const KEY = 'appearance';

/**
 * The look chosen on this device. It isn't in the Store, because it isn't synced, and because the
 * first thing on the screen needs it already, before the data is open.
 */
export function readAppearance(): Appearance {
  try {
    return toAppearance(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return DEFAULT_APPEARANCE; // Storage can be blocked in a browser.
  }
}

export function saveAppearance(appearance: Appearance) {
  try {
    localStorage.setItem(KEY, JSON.stringify(appearance));
  } catch (error) {
    console.warn('The appearance could not be saved', error);
  }
}
