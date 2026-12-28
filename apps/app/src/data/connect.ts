import { createApi } from '@love/api-client';
import { getRandomBytes } from 'expo-crypto';
import { openDatabaseAsync } from 'expo-sqlite';

import { LocalStore } from './local';
import type { Store } from './store';
import { SyncedStore } from './synced';

const SYNC_EVERY_MS = 10_000;

/** Phones keep their data in SQLite, and sync it if there is a server. Call it once. */
export async function connect(): Promise<Store> {
  const db = await openDatabaseAsync('love.db');
  const local = await LocalStore.open(
    {
      exec: (source) => db.execAsync(source),
      run: async (source, values) => void (await db.runAsync(source, values)),
      all: (source, values) => db.getAllAsync(source, values),
    },
    { now: Date.now, randomBytes: getRandomBytes },
  );
  const serverUrl = process.env.EXPO_PUBLIC_SERVER_URL;
  if (!serverUrl) return local;
  const store = new SyncedStore(local, createApi(serverUrl));
  void store.sync();
  setInterval(() => void store.sync(), SYNC_EVERY_MS);
  return store;
}
