import { getRandomBytes } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';
import { shareAsync } from 'expo-sharing';
import { openDatabaseAsync } from 'expo-sqlite';
import { AppState } from 'react-native';

import type { Connection, Opened } from './connection';
import { DeviceData } from './device';
import { LocalStore } from './local';
import { AppLock } from './lock';
import { savedLock } from './lock-saved';
import { owner } from './owner';
import { timeout } from './request';

const SYNC_EVERY_MS = 10_000;

/** Phones keep their data in SQLite. `show` gets what to show, now and after every change. Call it once. */
export async function connect(show: (opened: Opened) => void): Promise<Connection> {
  const db = await openDatabaseAsync('love.db');
  const local = await LocalStore.open(
    {
      exec: (source) => db.execAsync(source),
      run: async (source, values) => void (await db.runAsync(source, values)),
      all: (source, values) => db.getAllAsync(source, values),
    },
    { now: Date.now, randomBytes: getRandomBytes },
  );
  const secret = { read: getItemAsync, write: setItemAsync, remove: deleteItemAsync };
  const sendOut = (url: string, headers: Record<string, string>) => fetch(url, { headers, signal: timeout() });
  const lock = new AppLock({ owner, secret, now: Date.now, saved: savedLock });
  const device = new DeviceData({ local, now: Date.now, secret, files: { save, pick }, sendOut, lock }, show);
  const look = () => {
    if (AppState.currentState === 'active') device.look();
  };
  setInterval(look, SYNC_EVERY_MS);
  AppState.addEventListener('change', look);
  return device;
}

/** Opens the phone's own sheet, where the person chooses a place for the file. */
async function save(name: string, text: string) {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  try {
    file.write(text);
    await shareAsync(file.uri, { dialogTitle: name });
  } finally {
    file.delete();
  }
}

async function pick(): Promise<string | undefined> {
  const { canceled, result } = await File.pickFileAsync();
  return canceled ? undefined : result.text();
}
