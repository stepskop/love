// A phone that connects to a server: signing in, the first sync, disconnecting and restoring a backup.
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

import { createApi } from '@love/api-client';
import { CZECH_NATIONAL_BANK, TRADING_212 } from '@love/connections';
import { SETTINGS_ID, uuidv7, type Edit } from '@love/core';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import type { Opened } from '../apps/app/src/data/connection';
import { DeviceData } from '../apps/app/src/data/device';
import { LocalStore } from '../apps/app/src/data/local';
import { RemoteStore } from '../apps/app/src/data/remote';
import { ACCOUNT, TestServer } from './server';
import { TRADING_212_KEYS } from './trading212';

const random = (count: number) => new Uint8Array(randomBytes(count));
const newId = () => uuidv7(Date.now(), random(10));
const clock = { now: Date.now, randomBytes: random };
const expense = (name: string, id = newId()): Edit => ({ kind: 'spending_item', id, fields: { name } });

class Phone {
  shown: Opened | undefined;
  readonly secrets = new Map<string, string>();
  saved: { name: string; text: string } | undefined;
  picked: string | undefined;
  offline = false;
  locked = false;
  data!: DeviceData;
  readonly #db = new DatabaseSync(':memory:');

  static async start(): Promise<Phone> {
    const phone = new Phone();
    await phone.restart();
    return phone;
  }

  async restart() {
    const db = this.#db;
    const local = await LocalStore.open(
      {
        exec: async (source) => db.exec(source),
        run: async (source, values) => void db.prepare(source).run(...values),
        all: async <Row>(source: string, values: (string | number | null)[]) => db.prepare(source).all(...values) as Row[],
      },
      clock,
    );
    this.data = new DeviceData(
      {
        local,
        now: Date.now,
        secret: {
          read: async (name) => this.secrets.get(name) ?? null,
          write: async (name, secret) => void this.secrets.set(name, secret),
          remove: async (name) => {
            if (this.locked) throw new Error('The phone is locked.');
            this.secrets.delete(name);
          },
        },
        files: { save: async (name, text) => void (this.saved = { name, text }), pick: async () => this.picked },
        send: async (request) => {
          if (this.offline) throw new TypeError('fetch failed');
          return fetch(request);
        },
        sendOut: async (url, headers) => {
          if (this.offline) throw new TypeError('fetch failed');
          return fetch(url.replace(TRADING_212, home.trading212.url).replace(CZECH_NATIONAL_BANK, home.trading212.url), { headers });
        },
      },
      (opened) => (this.shown = opened),
    );
    await this.data.open();
  }

  /** Everything in the database, except how the tables look and which device it is. */
  rows() {
    const tables = this.#db.prepare(`SELECT name FROM sqlite_schema WHERE type = 'table'`).all() as { name: string }[];
    return tables.flatMap(({ name }) => this.#db.prepare(`SELECT * FROM ${name}`).all()).filter((row) => row.name !== 'tables' && row.name !== 'device_id');
  }

  get #ready() {
    if (this.shown?.kind !== 'ready') throw new Error(`The phone shows ${this.shown?.kind}`);
    return this.shown;
  }
  get store() {
    return this.#ready.store;
  }
  get apps() {
    return this.#ready.apps;
  }

  async names() {
    return (await this.store.list('spending_item')).map(({ name }) => name).sort();
  }

  async sync() {
    await this.store.sync();
    await this.store.sync();
  }

  connect(create = false, server = home.url) {
    return this.data.connect(server, ACCOUNT, create);
  }
}

let home: TestServer;
beforeEach(async () => {
  home = await TestServer.start();
});
afterEach(() => home.remove());

/** What a browser shows. */
const browser = (server = home) =>
  new RemoteStore(
    createApi(server.url, (request) => {
      request.headers.set('Authorization', server.signedIn.Authorization);
      return fetch(request);
    }),
    clock,
  );
const onServer = async () => (await browser().list('spending_item')).map(({ name }) => name).sort();

test('the first start asks where the data should be, and only once', async () => {
  const phone = await Phone.start();
  expect(phone.shown).toEqual({ kind: 'start' });
  await phone.data.startHere();
  await phone.store.save([expense('Rent')]);
  expect(await phone.store.status()).toEqual({ kind: 'saved' });
  await phone.restart();
  expect(await phone.names()).toEqual(['Rent']);
});

test('creates the first account on a new server', async () => {
  const empty = await TestServer.start({ account: false });
  try {
    const phone = await Phone.start();
    expect(await phone.data.find(empty.url)).toBe('first');
    expect(await phone.connect(true, empty.url)).toBeUndefined();
    expect(phone.shown).toMatchObject({ kind: 'ready', email: ACCOUNT.email, server: empty.url });
    expect(await phone.data.find(empty.url)).toBe('nobody');
  } finally {
    await empty.remove();
  }
});

test('says what is wrong with an address or a password, and changes nothing', async () => {
  const phone = await Phone.start();
  await expect(phone.data.find('http://localhost:1')).rejects.toThrow('doesn’t answer');
  await expect(phone.data.find(`${home.url}/nothing`)).rejects.toThrow('no Love server');
  await expect(phone.data.connect(home.url, { ...ACCOUNT, password: 'wrong' }, false)).rejects.toThrow('The email or the password is wrong.');
  expect(phone.shown).toEqual({ kind: 'start' });
  expect(phone.secrets.size).toBe(0);
});

test('with data on one side only, nothing is asked', async () => {
  const phone = await Phone.start();
  await phone.data.startHere();
  await phone.store.save([expense('Rent')]);
  expect(await phone.connect()).toBeUndefined();
  await phone.sync();
  expect(await onServer()).toEqual(['Rent']);

  const second = await Phone.start();
  expect(await second.connect()).toBeUndefined();
  expect(await second.names()).toEqual(['Rent']);
  await second.sync();
  expect(await second.store.status()).toEqual({ kind: 'synced' });
});

describe('when both places have data', () => {
  const shared = newId();
  /** The same item has a newer name on the phone. */
  async function both() {
    await browser().save([expense('Old name', shared), expense('Server'), { kind: 'settings', id: SETTINGS_ID, fields: { start: { month: '2027-01', minor: 5 } } }]);
    const phone = await Phone.start();
    await phone.data.startHere();
    await phone.store.save([expense('New name', shared), expense('Phone')]);
    const other = await Phone.start(); // Already syncs.
    await other.connect();
    const question = await phone.connect();
    expect(question!.server).toBeLessThanOrEqual(question!.device);
    expect(await phone.names()).toEqual(['New name', 'Phone']); // Nothing happened yet.
    return { phone, other };
  }

  test.each([
    ['combine', ['New name', 'Phone', 'Server'], 5],
    ['server', ['Old name', 'Server'], 5],
    ['device', ['New name', 'Phone'], undefined],
  ] as const)('%s', async (how, expected, start) => {
    const { phone, other } = await both();
    await phone.data.choose(how);
    await phone.sync();
    await other.sync();
    expect(await phone.names()).toEqual(expected);
    expect(await onServer()).toEqual(expected);
    expect(await other.names()).toEqual(expected);
    for (const store of [phone.store, other.store, browser()]) {
      expect((await store.list('settings'))[0]?.start?.minor).toBe(start);
    }
    // The backup from before brings the phone's data back, everywhere.
    await (await phone.data.savedBackup())!.restore();
    await phone.sync();
    await other.sync();
    expect(await phone.names()).toEqual(['New name', 'Phone']);
    expect(await onServer()).toEqual(['New name', 'Phone']);
    expect(await other.names()).toEqual(['New name', 'Phone']);
  });

  test('going back signs out again', async () => {
    const { phone } = await both();
    const sessions = async () => (await home.query('SELECT 1 FROM sessions')).length;
    const before = await sessions();
    phone.data.cancel();
    await expect.poll(sessions).toBe(before - 1);
    await expect(phone.data.choose('combine')).rejects.toThrow('Sign in again');
    expect(phone.shown).toMatchObject({ kind: 'ready', server: undefined });
  });
});

test('after disconnecting everything stays, and connecting again asks nothing', async () => {
  const phone = await Phone.start();
  await phone.connect();
  await phone.store.save([expense('Rent')]);
  await phone.sync();
  await phone.data.disconnect();
  expect(phone.secrets.size).toBe(0);
  expect(phone.shown).toMatchObject({ kind: 'ready', server: undefined });
  await phone.store.save([expense('Offline')]);
  await browser().save([expense('Meanwhile')]);
  expect(await phone.names()).toEqual(['Offline', 'Rent']);
  await expect.poll(async () => (await home.query('SELECT 1 FROM sessions')).length).toBe(1); // Only the browser of the test.

  expect(await phone.connect()).toBeUndefined();
  await phone.sync();
  expect(await phone.names()).toEqual(['Meanwhile', 'Offline', 'Rent']);
  expect(await onServer()).toEqual(['Meanwhile', 'Offline', 'Rent']);
});

test('disconnecting works without a connection', async () => {
  const phone = await Phone.start();
  await phone.connect();
  phone.offline = true;
  await phone.data.disconnect();
  expect(phone.shown).toMatchObject({ kind: 'ready', server: undefined });
});

test('moving to another server takes everything there', async () => {
  const other = await TestServer.start();
  try {
    const phone = await Phone.start();
    await phone.connect();
    await phone.store.save([expense('Rent')]);
    await phone.sync();
    expect(await phone.connect(false, other.url)).toBeUndefined();
    await phone.sync();
    expect((await browser(other).list('spending_item')).map(({ name }) => name)).toEqual(['Rent']);
  } finally {
    await other.remove();
  }
});

test('when the server signs the phone out, it says so, keeps working, and goes on after signing in', async () => {
  const phone = await Phone.start();
  await phone.connect();
  await home.query('DELETE FROM sessions WHERE token_hash <> $1', [await import('node:crypto').then(({ createHash }) => createHash('sha256').update(home.token).digest())]);
  await phone.store.save([expense('Rent')]);
  await phone.sync();
  expect(await phone.store.status()).toEqual({ kind: 'signedOut' });
  await phone.restart();
  await phone.sync();
  expect(await phone.store.status()).toEqual({ kind: 'signedOut' });
  expect(await phone.connect()).toBeUndefined();
  await phone.sync();
  expect(await phone.store.status()).toEqual({ kind: 'synced' });
  expect(await onServer()).toEqual(['Rent']);
});

test('a backup file moves everything to a phone without a server', async () => {
  const phone = await Phone.start();
  await phone.data.startHere();
  await phone.store.save([expense('Rent')]);
  await phone.data.saveBackup();
  expect(phone.saved!.name).toMatch(/^love-backup-/);
  const second = await Phone.start();
  await second.data.startHere();
  await second.store.save([expense('Replaced')]);
  expect(await second.data.pickBackup()).toBeUndefined();
  second.picked = 'something else';
  await expect(second.data.pickBackup()).rejects.toThrow('isn’t a backup of Love');
  second.picked = phone.saved!.text;
  await (await second.data.pickBackup())!.restore();
  expect(await second.names()).toEqual(['Rent']);
});

describe('deleting the data', () => {
  test('without a server, nothing is left, also no key, and the app starts from the beginning', async () => {
    const phone = await Phone.start();
    await phone.data.startHere();
    await phone.store.save([expense('Rent')]);
    await phone.apps.connect('trading212', TRADING_212_KEYS);
    const { store, apps } = phone;
    await phone.data.deleteData();
    expect(phone.shown).toEqual({ kind: 'start', deleted: 'everything' });
    expect(phone.secrets.size).toBe(0);
    expect(phone.rows()).toEqual([]);

    // What was still running can't bring anything back.
    await expect(store.save([expense('Late')])).rejects.toThrow('was deleted');
    await expect(apps.connect('trading212', TRADING_212_KEYS)).rejects.toThrow('was deleted');
    expect(phone.secrets.size).toBe(0);

    await phone.data.startHere();
    expect([await phone.names(), (await phone.apps.list()).connections]).toEqual([[], []]);
    await phone.store.save([expense('New')]);
    await phone.restart();
    expect(await phone.names()).toEqual(['New']);
  });

  test('with a server, it keeps everything, and connecting again brings it back', async () => {
    const phone = await Phone.start();
    await phone.data.startHere();
    await phone.store.save([expense('Rent')]);
    await phone.connect();
    await phone.sync();
    await phone.apps.connect('trading212', TRADING_212_KEYS);
    expect(await phone.data.savedBackup()).toBeDefined();
    phone.offline = true;
    await phone.store.save([expense('Not sent')]);
    await phone.sync();
    expect(await phone.data.unsent()).toBeGreaterThan(0);
    phone.offline = false;
    await phone.sync();
    expect(await phone.data.unsent()).toBe(0);

    await phone.data.deleteData();
    expect(phone.shown).toEqual({ kind: 'start', deleted: 'here' });
    expect([phone.secrets.size, phone.rows()]).toEqual([0, []]);
    expect(await onServer()).toEqual(['Not sent', 'Rent']);
    await expect.poll(async () => (await home.query('SELECT 1 FROM sessions')).length).toBe(1); // Only the browser of the test.
    expect(await phone.data.savedBackup()).toBeUndefined();

    expect(await phone.connect()).toBeUndefined();
    expect(await phone.names()).toEqual(['Not sent', 'Rent']);
    expect((await phone.apps.list()).connections).toHaveLength(1);
  });

  test('an answer that comes too late is not saved', async () => {
    const phone = await Phone.start();
    await phone.connect();
    await browser().save([expense('From elsewhere')]);
    const running = Promise.all([phone.store.sync(), phone.apps.connect('trading212', TRADING_212_KEYS).catch(() => {})]);
    await phone.data.deleteData();
    await running;
    expect([phone.secrets.size, phone.rows()]).toEqual([0, []]);
  });

  test('when the keys can’t be deleted, nothing is, and it can be done again', async () => {
    const phone = await Phone.start();
    await phone.data.startHere();
    await phone.store.save([expense('Rent')]);
    phone.locked = true;
    await expect(phone.data.deleteData()).rejects.toThrow('locked');
    expect(await phone.names()).toEqual(['Rent']);
    phone.locked = false;
    await phone.data.deleteData();
    expect(phone.rows()).toEqual([]);
  });
});

describe('deleting the data on the server', () => {
  const connected = async (...names: string[]) => {
    const phone = await Phone.start();
    await phone.connect();
    if (names.length > 0) await phone.store.save(names.map((name) => expense(name)));
    await phone.sync();
    return phone;
  };
  const left = async () =>
    Object.fromEntries(await Promise.all(['changes', 'objects', 'sessions', 'connections'].map(async (table) => [table, (await home.query(`SELECT 1 FROM ${table}`)).length])));
  const NOTHING = { changes: 0, objects: 0, sessions: 0, connections: 0 };

  test('the device keeps its copy, with what others sent, and can connect again', async () => {
    const phone = await connected('Rent');
    await phone.apps.connect('trading212', TRADING_212_KEYS);
    await browser().save([expense('From elsewhere')]);
    phone.offline = true;
    await phone.store.save([expense('Not sent')]);
    phone.offline = false;
    await phone.data.deleteOnServer(ACCOUNT.password, false);
    expect(await left()).toEqual(NOTHING);
    expect(phone.shown).toMatchObject({ kind: 'ready', server: undefined });
    expect(phone.secrets.size).toBe(0);
    expect(await phone.names()).toEqual(['From elsewhere', 'Not sent', 'Rent']);
    expect((await phone.apps.list()).connections).toEqual([]);

    expect(await phone.connect()).toBeUndefined();
    await phone.sync();
    const other = await Phone.start();
    await other.connect();
    expect(await other.names()).toEqual(['From elsewhere', 'Not sent', 'Rent']);
  });

  test('another device is signed out, keeps its copy, and brings it back when it signs in again', async () => {
    const phone = await connected('Rent');
    const other = await connected();
    expect(await other.names()).toEqual(['Rent']);
    await phone.data.deleteOnServer(ACCOUNT.password, true);
    expect(phone.shown).toEqual({ kind: 'start', deleted: 'both' });
    expect([phone.secrets.size, phone.rows(), await left()]).toEqual([0, [], NOTHING]);

    await other.sync();
    expect(await other.store.status()).toEqual({ kind: 'signedOut' });
    expect(await other.names()).toEqual(['Rent']);
    expect(await other.connect()).toBeUndefined();
    await other.sync();
    expect(await other.store.status()).toEqual({ kind: 'synced' });
    await phone.connect();
    expect(await phone.names()).toEqual(['Rent']);
  });

  test('a device that signs in to an account with new data is asked what to do', async () => {
    const phone = await connected('Old');
    const other = await connected();
    await phone.data.deleteOnServer(ACCOUNT.password, true);
    await phone.connect();
    await phone.store.save([expense('New')]);
    await phone.sync();
    expect(await other.connect()).toBeDefined();
    await other.data.choose('server');
    expect(await other.names()).toEqual(['New']);
  });

  test.each([false, true])('nothing is deleted with a wrong password or without a connection (also here: %s)', async (alsoHere) => {
    const phone = await connected('Rent');
    await expect(phone.data.deleteOnServer('wrong', alsoHere)).rejects.toThrow('Nothing was deleted. The password is wrong.');
    phone.offline = true;
    await expect(phone.data.deleteOnServer(ACCOUNT.password, alsoHere)).rejects.toThrow('Nothing was deleted. There is no connection to the server.');
    phone.offline = false;
    await phone.sync();
    expect(await phone.store.status()).toEqual({ kind: 'synced' });
    expect([await phone.names(), await onServerNow()]).toEqual([['Rent'], 1]);
  });

  test('when only the device can’t be emptied, it says so, and that can be done again', async () => {
    const phone = await connected('Rent');
    phone.locked = true;
    await expect(phone.data.deleteOnServer(ACCOUNT.password, true)).rejects.toThrow('deleted from the server, but not from this device. The phone is locked.');
    expect(await left()).toEqual(NOTHING);
    expect(phone.shown).toMatchObject({ kind: 'ready', server: undefined });
    phone.locked = false;
    await phone.data.deleteData();
    expect(phone.rows()).toEqual([]);
  });

  const onServerNow = async () => (await home.query('SELECT 1 FROM objects')).length;
});

describe('connected apps', () => {
  const values = async (phone: Phone) => (await phone.apps.list()).connections.map(({ data }) => data.value);

  test('without a server, the phone keeps the key and asks Trading 212 itself', async () => {
    const phone = await Phone.start();
    await phone.data.startHere();
    expect(phone.apps.keptOn).toBe('device');
    await expect(phone.apps.connect('trading212', { ...TRADING_212_KEYS, secret: 'wrong' })).rejects.toThrow('doesn’t accept this key');
    expect([await values(phone), phone.secrets.size]).toEqual([[], 0]);
    await phone.apps.connect('trading212', TRADING_212_KEYS);
    await phone.restart();
    phone.offline = true;
    // The refused request counts too.
    expect(await phone.apps.list()).toMatchObject({ connections: [{ requests: 5, lastRequests: 4, data: { value: 10_000_00, gain: 1_000_00, rate: { currency: 'EUR', perUnit: 24.5 } } }] });
    expect(phone.saved).toBeUndefined();
    await phone.data.saveBackup();
    expect(phone.saved!.text).not.toMatch(/made-up|trading212/);
    await phone.apps.disconnect('trading212');
    expect([await values(phone), phone.secrets.size]).toEqual([[], 0]);
  });

  test('with a server, the key is only there, and the phone shows the last portfolio offline', async () => {
    const phone = await Phone.start();
    await phone.connect();
    expect(phone.apps.keptOn).toBe('server');
    await phone.apps.connect('trading212', TRADING_212_KEYS);
    expect([...phone.secrets.keys()]).toEqual(['love-session']);
    phone.offline = true;
    await phone.restart();
    expect(await values(phone)).toEqual([10_000_00]);
    // The screen starts with it, and doesn't wait for the server.
    expect((await phone.apps.last!())?.connections).toMatchObject([{ service: 'trading212', data: { value: 10_000_00 } }]);
    await expect(phone.apps.refresh('trading212')).rejects.toThrow('There is no connection to the server. Try again later.');

    // The next account must not see it.
    phone.offline = false;
    const other = await TestServer.start();
    try {
      await phone.data.disconnect();
      expect(await values(phone)).toEqual([]);
      await phone.connect(false, other.url);
      phone.offline = true;
      expect(await phone.apps.last!()).toBeUndefined();
      await expect(phone.apps.list()).rejects.toThrow('no connection');
    } finally {
      await other.remove();
    }
  });
});
