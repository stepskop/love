import { getRandomBytes } from 'expo-crypto';
import { openDatabaseAsync } from 'expo-sqlite';

import type { Connection, Opened } from './connection';
import { LocalStore } from './local';
import type { Store } from './store';

/** Phones keep their data in SQLite. Choosing a server and signing in come next, see step 2.4 in docs/next-steps.md. Call it once. */
export function connect(show: (opened: Opened) => void): Connection {
  const notYet = () => Promise.reject(new Error('This doesn’t work on the phone yet.'));
  return { open: async () => show({ kind: 'ready', store: await openStore() }), signIn: notYet, createAccount: notYet, signOut: notYet, saveBackup: notYet, pickBackup: notYet };
}

async function openStore(): Promise<Store> {
  const db = await openDatabaseAsync('love.db');
  return LocalStore.open(
    {
      exec: (source) => db.execAsync(source),
      run: async (source, values) => void (await db.runAsync(source, values)),
      all: (source, values) => db.getAllAsync(source, values),
    },
    { now: Date.now, randomBytes: getRandomBytes },
  );
}
