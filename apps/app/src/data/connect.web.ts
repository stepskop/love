import { createApi } from '@love/api-client';
import { getRandomBytes } from 'expo-crypto';

import { RemoteStore } from './remote';
import type { Store } from './store';

const LOOK_EVERY_MS = 10_000;

/**
 * The browser reads and saves on the server that the page came from. Call it once.
 *
 * The desktop app will use the web build too, but must work offline, so it needs a LocalStore here.
 * See "Desktop" in docs/architecture.md.
 */
export async function connect(): Promise<Store> {
  const store = new RemoteStore(createApi(window.location.origin), { now: Date.now, randomBytes: getRandomBytes });
  const look = () => {
    if (document.visibilityState === 'visible') void store.sync();
  };
  look();
  setInterval(look, LOOK_EVERY_MS);
  document.addEventListener('visibilitychange', look);
  window.addEventListener('online', look);
  return store;
}
