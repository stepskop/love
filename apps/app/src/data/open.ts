import { createApi } from '@love/api-client';
import { getRandomBytes } from 'expo-crypto';
import { openDatabaseAsync } from 'expo-sqlite';

import { Store } from './store';

const SYNC_EVERY_MS = 10_000;

/** Opens the database on this device and keeps it in sync. Call it once. */
export async function openStore(serverUrl: string | undefined): Promise<Store> {
  const db = await openDatabaseAsync('love.db');
  const store = await Store.open(
    {
      exec: (source) => db.execAsync(source),
      run: async (source, values) => void (await db.runAsync(source, values)),
      all: (source, values) => db.getAllAsync(source, values),
    },
    { api: serverUrl ? createApi(serverUrl) : undefined, now: Date.now, randomBytes: getRandomBytes },
  );
  void store.sync();
  setInterval(() => void store.sync(), SYNC_EVERY_MS);
  return store;
}
