// The sync rules, tested with the real store of the app and the real server.
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { createApi } from '@love/api-client';
import { correctionId, isValid, KINDS, kinds, SETTINGS_ID, taxTemplates, uuidv7, type Edit, type Kind, type Objects } from '@love/core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { LocalStore } from '../apps/app/src/data/local';
import { MIGRATIONS } from '../apps/app/src/data/migrations';
import type { Sql } from '../apps/app/src/data/sql';
import { RemoteStore } from '../apps/app/src/data/remote';
import { validChange } from '../apps/app/src/data/tables';
import { SyncedStore } from '../apps/app/src/data/synced';
import { Store as ServerStore } from '../server/src/store';
import { TestServer } from './server';

const YEAR = 365 * 24 * 60 * 60 * 1000;
const crowns = (whole: number) => ({ minor: whole * 100 });

/** What the network does to one request. */
type Network = (request: Request, send: () => Promise<Response>) => Promise<Response>;
const offline: Network = async () => {
  throw new TypeError('fetch failed');
};
/** The server gets the request and saves it, but the device never sees the answer. */
const answerLost: Network = async (_, send) => {
  await send();
  throw new TypeError('fetch failed');
};
const online: Network = (_, send) => send();

let server: TestServer;
const signedIn = (request: Request) => {
  request.headers.set('Authorization', server.signedIn.Authorization);
  return fetch(request);
};
let folder: string;
beforeEach(async () => {
  server = await TestServer.start();
});
afterEach(() => server.remove());
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'love-devices-'));
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

class Device {
  network: Network = offline;
  clock = () => Date.now();
  store!: SyncedStore;
  readonly file = join(folder, `${randomUUID()}.db`);
  #db: DatabaseSync | undefined;

  static async start(): Promise<Device> {
    const device = new Device();
    await device.restart();
    return device;
  }

  /** Closes the app and opens it again with the same data. */
  async restart() {
    this.#db?.close();
    const db = new DatabaseSync(this.file);
    this.#db = db;
    const local = await LocalStore.open(toSql(db), {
      now: () => this.clock(),
      randomBytes: (count) => new Uint8Array(randomBytes(count)),
    });
    const api = createApi(server.url, (request) => this.network(request, () => signedIn(request)));
    this.store = new SyncedStore(local, api);
  }

  async add(name: string, whole: number): Promise<string> {
    const id = uuidv7(Date.now(), new Uint8Array(randomBytes(10)));
    await this.edit(id, { name, amount: crowns(whole) });
    return id;
  }

  async edit(id: string, { deleted, ...fields }: Partial<Objects['income_item']> & { deleted?: boolean }) {
    await this.store.save([{ kind: 'income_item', id, fields, deleted }]);
    await pause(); // So that edits made one after the other have different times.
  }

  async sync() {
    this.network = online;
    await this.store.sync(); // One may be running already, from the last save.
    await this.store.sync();
    this.network = offline;
  }

  /** The item with its older values, whether it is deleted or not. */
  async item(id: string) {
    for (const deleted of [false, true]) {
      const found = (await this.store.list('income_item', { deleted })).find((item) => item.id === id);
      if (!found) continue;
      const older = await this.store.history('income_item', id);
      return {
        ...found,
        deleted,
        olderNames: older.flatMap((value) => (value.field === 'name' ? [value.value] : [])),
        olderAmounts: older.flatMap((value) => (value.field === 'amount' ? [value.value] : [])),
      };
    }
    throw new Error('This device does not have the item');
  }

  status() {
    return this.store.status();
  }

  /** Every saved change, to compare devices. */
  changes() {
    const db = new DatabaseSync(this.file, { readOnly: true });
    const rows = db.prepare('SELECT * FROM changes ORDER BY id').all();
    db.close();
    return rows;
  }
}

const toSql = (db: DatabaseSync): Sql => ({
  exec: async (source) => db.exec(source),
  run: async (source, values) => void db.prepare(source).run(...values),
  all: async <Row>(source: string, values: (string | number | null)[]) => db.prepare(source).all(...values) as Row[],
});

const pause = () => new Promise((resolve) => setTimeout(resolve, 3));

const onServer = async () => {
  const all: { id: string; seq: number }[] = [];
  for (;;) {
    const page = await (await fetch(`${server.url}/api/v1/changes?after=${all.at(-1)?.seq ?? 0}`, { headers: server.signedIn })).json();
    all.push(...page.changes);
    if (!page.hasMore) return all;
  }
};

/** Two devices that both have the same item. */
async function twoDevices() {
  const [a, b] = [await Device.start(), await Device.start()];
  const id = await a.add('Office rental', 8000);
  await a.sync();
  await b.sync();
  return { a, b, id };
}

/** Both devices and the server show the same. The devices work out the objects in SQL, and the server in TypeScript. */
async function expectSame(a: Device, b: Device, id: string) {
  expect(await a.item(id)).toEqual(await b.item(id));
  await expectServerAgrees(a);
}

async function expectServerAgrees(device: Device) {
  const browser = openBrowser();
  for (const deleted of [false, true]) {
    const items = await device.store.list('income_item', { deleted });
    expect(await browser.list('income_item', { deleted })).toEqual(items);
    for (const { id } of items) {
      expect(await browser.history('income_item', id)).toEqual(await device.store.history('income_item', id));
    }
  }
}

/** The store that the web app uses. */
function openBrowser(network: Network = online) {
  const api = createApi(server.url, (request) => network(request, () => signedIn(request)));
  return new RemoteStore(api, { now: Date.now, randomBytes: random });
}

const random = (count: number) => new Uint8Array(randomBytes(count));
const newId = () => uuidv7(Date.now(), random(10));

describe('conflicts', () => {
  test('different fields: both devices get both changes', async () => {
    const { a, b, id } = await twoDevices();
    await a.edit(id, { name: 'Desk rental' });
    await b.edit(id, { amount: crowns(9000) });
    await a.sync();
    await b.sync();
    await a.sync();
    expect(await a.item(id)).toMatchObject({ name: 'Desk rental', amount: crowns(9000) });
    await expectSame(a, b, id);
  });

  test.each(['older edit is sent first', 'newer edit is sent first'])('same field, %s: the newer edit wins', async (order) => {
    const { a, b, id } = await twoDevices();
    await a.edit(id, { amount: crowns(1) });
    await b.edit(id, { amount: crowns(2) });
    const devices = order.startsWith('older') ? [a, b, a] : [b, a, b];
    for (const device of devices) await device.sync();
    expect(await a.item(id)).toMatchObject({ amount: crowns(2), olderAmounts: [crowns(1), crowns(8000)] });
    await expectSame(a, b, id);
  });

  test('both correct the same month: there is one correction, the later one', async () => {
    const [one, other] = [await Device.start(), await Device.start()];
    const correct = (device: Device, amount: Objects['correction']['amount'], deleted = false) =>
      device.store.save([{ kind: 'correction', id: correctionId('2027-04'), fields: { month: '2027-04', amount }, deleted }]);
    await correct(one, { set: 236_000_00 });
    await pause();
    await correct(other, { by: -14_000_00 });
    for (const device of [one, other, one]) await device.sync();
    const saved = [{ id: correctionId('2027-04'), month: '2027-04', amount: { by: -14_000_00 } }];
    for (const device of [one, other]) expect(await device.store.list('correction')).toEqual(saved);

    // Removed, and then corrected again in the browser.
    await one.store.save([{ kind: 'correction', id: correctionId('2027-04'), deleted: true }]);
    await one.sync();
    await other.sync();
    expect(await other.store.list('correction')).toEqual([]);
    await pause();
    await correct(other, { set: 5 });
    await other.sync();
    await one.sync();
    expect(await one.store.list('correction')).toEqual([{ ...saved[0], amount: { set: 5 } }]);
  });

  test('both put money into the same savings: both payments count', async () => {
    const [one, other] = [await Device.start(), await Device.start()];
    const [car, a, b] = [0, 1, 2].map((at) => uuidv7(Date.now() + at, new Uint8Array(randomBytes(10)))) as [string, string, string];
    await one.store.save([{ kind: 'savings', id: car, fields: { name: 'Car', currency: 'CZK', opening: 5_000_00, goal: 90_000_00 } }]);
    await one.sync();
    await other.sync();
    const put = (device: Device, id: string, minor: number) => device.store.save([{ kind: 'savings_move', id, fields: { savingsId: car, month: '2027-04', minor, fromFreeMoney: true } }]);
    await put(one, a, 1_000_00);
    await put(other, b, -300_00);
    await other.store.save([{ kind: 'savings', id: car, fields: { goal: 80_000_00 } }]);
    for (const device of [one, other, one]) await device.sync();
    for (const device of [one, other]) {
      expect(await device.store.list('savings')).toEqual([{ id: car, name: 'Car', currency: 'CZK', opening: 5_000_00, goal: 80_000_00 }]);
      expect((await device.store.list('savings_move')).map(({ id, minor, fromFreeMoney }) => [id, minor, fromFreeMoney]).sort()).toEqual([[a, 1_000_00, true], [b, -300_00, true]]);
    }
  });

  test('deleted on one, edited later on the other: it stays deleted, and can be restored', async () => {
    const { a, b, id } = await twoDevices();
    await a.edit(id, { deleted: true });
    await b.edit(id, { name: 'Desk rental' });
    await b.sync();
    await a.sync();
    await b.sync();
    expect(await b.item(id)).toMatchObject({ deleted: true, name: 'Desk rental' });
    await expectSame(a, b, id);

    await b.edit(id, { deleted: false });
    await b.sync();
    await a.sync();
    expect((await a.item(id)).deleted).toBe(false);
  });
});

describe('wrong clocks', () => {
  test('a clock that is a year ahead wins only until someone edits after it', async () => {
    const { a, b, id } = await twoDevices();
    a.clock = () => Date.now() + YEAR;
    await a.edit(id, { amount: crowns(1) });
    await a.sync();
    await pause();
    await b.edit(id, { amount: crowns(2) }); // b has not seen a's edit.
    await b.sync();
    await a.sync();
    expect((await a.item(id)).amount).toEqual(crowns(2));
    await expectSame(a, b, id);
  });

  test('a clock that is a year behind can still change what it sees', async () => {
    const { a, b, id } = await twoDevices();
    b.clock = () => Date.now() - YEAR;
    await b.edit(id, { amount: crowns(3) });
    expect((await b.item(id)).amount).toEqual(crowns(3));
    await b.sync();
    await a.sync();
    expect((await a.item(id)).amount).toEqual(crowns(3));
  });

  test('a clock that is corrected between two offline edits keeps them in order', async () => {
    const { a, b, id } = await twoDevices();
    // The ids are random after the time, so repeat this to rule out luck.
    for (let i = 1; i <= 10; i++) {
      a.clock = () => Date.now() + YEAR;
      await a.edit(id, { amount: crowns(i) });
      a.clock = () => Date.now();
      await a.edit(id, { amount: crowns(i * 100) });
      expect((await a.item(id)).amount).toEqual(crowns(i * 100));
      await a.sync();
      await b.sync();
      expect((await b.item(id)).amount).toEqual(crowns(i * 100));
      await expectSame(a, b, id);
    }
  });
});

describe('lost connections', () => {
  test('a lost answer: sending again saves nothing twice', async () => {
    const a = await Device.start();
    const id = await a.add('Bonus', 100);
    a.network = answerLost;
    await a.store.sync();
    await a.store.sync();
    const saved = await onServer();
    expect(saved).toHaveLength(2); // The name and the amount.
    expect(await a.status()).toEqual({ kind: 'waiting', count: 2 });

    await a.sync();
    expect(await onServer()).toEqual(saved);
    expect(await a.status()).toEqual({ kind: 'synced' });
    expect(await a.item(id)).toMatchObject({ name: 'Bonus', amount: crowns(100), olderAmounts: [] });
  });

  test('the app closes before it hears back: nothing is lost', async () => {
    const { a, b, id } = await twoDevices();
    await a.edit(id, { amount: crowns(5) });
    a.network = answerLost;
    await a.store.sync();
    await a.restart();
    expect((await a.item(id)).amount).toEqual(crowns(5));
    await a.sync();
    await b.sync();
    await expectSame(a, b, id);
    expect((await b.item(id)).olderAmounts).toEqual([crowns(8000)]);
  });

  test('the connection drops at every possible request of a long sync', async () => {
    const a = await Device.start();
    const id = await a.add('Many edits', 0);
    // More than two batches to send, and more than two pages to fetch.
    for (let i = 0; i < 1100; i++) await a.store.save([{ kind: 'income_item', id, fields: { amount: crowns(i) } }]);

    const b = await Device.start();
    for (const device of [a, b]) {
      for (let allowed = 0; (await device.status()).kind !== 'synced'; allowed++) {
        expect(allowed).toBeLessThan(20);
        let used = 0;
        device.network = (request, send) => (used++ < allowed ? online(request, send) : answerLost(request, send));
        await device.store.sync();
        await device.store.sync();
        await device.restart();
        used = 0;
        await device.store.sync();
      }
    }
    expect(await onServer()).toHaveLength(1102);
    expect(a.changes()).toHaveLength(1102);
    expect(b.changes()).toEqual(a.changes());
    expect((await b.item(id)).amount).toEqual(crowns(1099));
  });

  test('an edit made while a sync is running is sent as well', async () => {
    const { a, b, id } = await twoDevices();
    await a.edit(id, { name: 'One' });
    let edited = false;
    a.network = async (request, send) => {
      if (!edited) {
        edited = true;
        await a.edit(id, { name: 'Two' });
      }
      return send();
    };
    await a.store.sync();
    expect(await a.status()).toEqual({ kind: 'synced' });
    await b.sync();
    expect((await b.item(id)).name).toBe('Two');
  });
});

describe('saving on the device', () => {
  test('a value that is too long is refused, and nothing of that save stays', async () => {
    const a = await Device.start();
    const id = await a.add('Bonus', 100);
    await expect(a.edit(id, { amount: crowns(5), name: 'x'.repeat(20_000) })).rejects.toThrow('too long');
    expect(await a.item(id)).toMatchObject({ name: 'Bonus', amount: crowns(100) });
    await a.sync();
    expect(await a.status()).toEqual({ kind: 'synced' });
  });

  test('a failure in the middle of a save undoes all of it', async () => {
    const db = new DatabaseSync(':memory:');
    const sql = toSql(db);
    let broken = false;
    const run = async (source: string, values: (string | number | null)[]) => {
      if (broken && source.includes('INSERT OR REPLACE INTO income_item')) throw new Error('disk full');
      return sql.run(source, values);
    };
    const store = await LocalStore.open({ ...sql, run }, { now: Date.now, randomBytes: (n) => new Uint8Array(randomBytes(n)) });
    const id = uuidv7(Date.now(), new Uint8Array(10));
    await store.save([{ kind: 'income_item', id, fields: { name: 'Before' } }]);
    broken = true;
    await expect(store.save([{ kind: 'income_item', id, fields: { name: 'After' } }])).rejects.toThrow('disk full');
    expect(await store.list('income_item')).toMatchObject([{ name: 'Before' }]);
    expect(await store.countWaiting()).toBe(1);
  });

  test('the status says when the server refuses, and the data stays', async () => {
    const a = await Device.start();
    const id = await a.add('Bonus', 100);
    a.network = async () => Response.json({ message: 'No space left' }, { status: 500 });
    await a.store.sync();
    await a.store.sync();
    expect(await a.status()).toEqual({ kind: 'failed', message: 'No space left' });
    expect((await a.item(id)).amount).toEqual(crowns(100));
  });

  test('wrong field names, types and kinds do not compile', () => {
    const id = '';
    const wrong: Edit[] = [
      // @ts-expect-error The name is misspelled.
      { kind: 'income_item', id, fields: { amuont: crowns(1) } },
      // @ts-expect-error An amount says what kind it is.
      { kind: 'income_item', id, fields: { amount: 1 } },
      // @ts-expect-error There is no such kind.
      { kind: 'incme', id, fields: {} },
    ];
    expect(wrong).toHaveLength(3); // The check is done by the compiler, see scripts/test.mjs.
  });
});

describe('edits to several objects', () => {
  const newIds = (count: number) => Array.from({ length: count }, () => uuidv7(Date.now(), new Uint8Array(randomBytes(10))));
  const rename = (ids: string[], name: string): Edit[] => ids.map((id) => ({ kind: 'income_item', id, fields: { name } }));

  test('another device never has a part of one, whatever the size and wherever the connection drops', async () => {
    const [a, b] = [await Device.start(), await Device.start()];
    // Edits of 7 and 300 changes don't fit evenly in batches and pages of 500.
    const [small, large] = [newIds(7), newIds(300)];
    a.network = offline;
    for (let i = 0; i < 80; i++) await a.store.save(rename(small, `Small ${i}`));
    for (let i = 0; i < 5; i++) await a.store.save(rename(large, `Large ${i}`));

    let steps = 0;
    const check = async () => {
      const names = new Map((await b.store.list('income_item')).map((item) => [item.id, item.name]));
      for (const ids of [small, large]) expect(new Set(ids.map((id) => names.get(id))).size).toBe(1);
    };
    while ((await a.status()).kind !== 'synced' || (await b.status()).kind !== 'synced') {
      expect(++steps).toBeLessThan(40);
      for (const device of [a, b]) {
        let used = 0;
        // A loses the connection after every batch, and B after every page or only at the end.
        const allowed = device === b && steps % 2 === 0 ? Infinity : 1;
        device.network = (request, send) => (used++ < allowed ? send() : offline(request, send));
        await device.store.sync();
        await check();
      }
    }
    expect(steps).toBeGreaterThan(3);
    expect((await b.store.list('income_item')).map((item) => item.name).sort()).toEqual(
      [...small.map(() => 'Small 79'), ...large.map(() => 'Large 4')].sort(),
    );
  });

  test('a time that the server corrected can bring back the other value', async () => {
    const store = await LocalStore.open(toSql(new DatabaseSync(':memory:')), {
      now: () => 5000,
      randomBytes: (count) => new Uint8Array(randomBytes(count)),
    });
    const [id] = newIds(1) as [string];
    await store.save(rename([id], 'Mine'));
    const [mine] = await store.waiting();
    await store.receive([{ ...mine!, id: uuidv7(4000, new Uint8Array(10)), value: 'Theirs', editedAt: 4000, seq: 1 }]);
    expect(await store.list('income_item')).toMatchObject([{ name: 'Mine' }]);
    await store.markSent([mine!], [{ id: mine!.id, seq: 2, editedAt: 3000 }]);
    expect(await store.list('income_item')).toMatchObject([{ name: 'Theirs' }]);
  });

  test('more than fits in one request is refused', async () => {
    const a = await Device.start();
    await expect(a.store.save(rename(newIds(501), 'x'))).rejects.toThrow('at most 500');
    expect(await a.store.list('income_item')).toEqual([]);
  });
});

describe('updating the app', () => {
  test('data from the first version stays, and what was waiting is sent', async () => {
    const a = await Device.start();
    const old = new DatabaseSync(join(folder, `${randomUUID()}.db`));
    old.exec(MIGRATIONS[0]!);
    const [item, change] = [uuidv7(1000, new Uint8Array(10)), (n: number) => uuidv7(n, new Uint8Array(randomBytes(10)))];
    const insert = old.prepare('INSERT INTO changes VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    insert.run(change(1), 'one:name', 'income_item', item, 'name', '"Bonus"', 1, 'd', null);
    insert.run(change(1), 'one:amount', 'income_item', item, 'amount', '{"minor":100}', 1, 'd', null);
    insert.run(change(2), null, 'income_item', item, 'name', '"From elsewhere"', 2, 'e', 7);

    const store = await LocalStore.open(toSql(old), { now: Date.now, randomBytes: (n) => new Uint8Array(randomBytes(n)) });
    expect(await store.list('income_item')).toEqual([{ id: item, name: 'From elsewhere', amount: { minor: 100 } }]);
    const waiting = await store.waiting();
    expect(waiting.map((c) => [c.editId, c.field])).toEqual([['one', 'name'], ['one', 'amount'], ['start-from-0', 'start']]);
    await new SyncedStore(store, createApi(server.url, signedIn)).sync();
    await a.sync();
    expect((await a.item(item)).name).toBe('Bonus');
  });

  /** Puts a device and the server back to before the update that gives older data a start. */
  const older = async (device: Device) => {
    const db = new DatabaseSync(device.file);
    for (const kind of kinds) db.exec(`DROP TABLE ${kind}`);
    db.exec(`PRAGMA user_version = 2; UPDATE meta SET value = '[[],[]]' WHERE name = 'tables'`);
    db.close();
    await server.query(`UPDATE meta SET value = '5' WHERE name = 'version'`);
    await server.query(`UPDATE meta SET value = '{}' WHERE name = 'kinds'`);
  };
  const update = async (...devices: Device[]) => {
    await server.stop();
    await server.start();
    for (const device of devices) await device.restart();
  };
  const startOf = async (store: Pick<LocalStore, 'list'>) => (await store.list('settings'))[0]?.start;

  test('older data starts from 0 after the update, as one change on the device and the server', async () => {
    const a = await Device.start();
    await a.add('Bonus', 100);
    await a.sync();
    expect(await startOf(a.store)).toBeUndefined();
    await older(a);
    await update(a);
    const zero = { month: '2027-01', minor: 0 };
    expect(await startOf(a.store)).toEqual(zero);
    expect((await openBrowser().list('settings'))[0]?.start).toEqual(zero);
    await a.sync();
    const b = await Device.start();
    await b.sync();
    expect(await startOf(b.store)).toEqual(zero);
    for (const device of [a, b]) expect(device.changes().filter(({ field }) => field === 'start')).toHaveLength(1);
    await expectServerAgrees(a);
    // It can be changed like any other.
    await b.store.save([{ kind: 'settings', id: SETTINGS_ID, fields: { start: { month: '2027-01', ...crowns(500) } } }]);
    await b.sync();
    await a.sync();
    expect(await startOf(a.store)).toEqual({ month: '2027-01', ...crowns(500) });
  });

  test('the update never replaces an amount that was entered, and adds nothing to an empty account', async () => {
    const [a, b] = [await Device.start(), await Device.start()];
    await older(a);
    await update(a);
    expect(await startOf(a.store)).toBeUndefined();
    expect(await server.query('SELECT 1 FROM changes')).toHaveLength(0);

    const entered = { month: '2027-01', ...crowns(500) };
    await a.add('Bonus', 100);
    await b.store.save([{ kind: 'settings', id: SETTINGS_ID, fields: { start: entered } }]);
    await b.sync();
    await older(a);
    await update(a);
    expect(await startOf(a.store)).toMatchObject({ minor: 0 }); // It doesn't know the other device's amount yet.
    await a.sync();
    await b.sync();
    for (const device of [a, b]) expect(await startOf(device.store)).toEqual(entered);
    await expectServerAgrees(a);
  });

  test('tables of another shape are built again from the changes', async () => {
    const a = await Device.start();
    const id = await a.add('Bonus', 100);
    await a.edit(id, { name: 'Yearly bonus' });
    const before = await a.item(id);
    const db = new DatabaseSync(a.file);
    for (const kind of kinds) db.exec(`DROP TABLE ${kind}`);
    db.exec('CREATE TABLE income_item (old TEXT); CREATE TABLE gone (old TEXT)');
    db.exec(`UPDATE meta SET value = '[["income_item"],["gone"]]' WHERE name = 'tables'`);
    db.close();
    await a.restart();
    expect(await a.item(id)).toEqual(before);
  });

  test('kinds, fields and shapes from another version are kept but not shown', async () => {
    const { a, b, id } = await twoDevices();
    const other = (kind: string, field: string, value: unknown, seconds: number) => ({
      id: uuidv7(Date.now() + seconds, new Uint8Array(randomBytes(10))), editId: 'x', entity: kind, entityId: id, field, value,
      editedAt: Date.now() - 1, deviceId: 'newer',
    });
    const changes = [
      other('not_known_yet', 'name', 'x', 1), other('income_item', 'color', 'red', 2),
      other('income_item', 'amount', { minor: 1.5 }, 3), other('income_item', 'name', 4, 4),
    ];
    const response = await server.post('/changes', { changes }, server.signedIn);
    expect(response.status).toBe(200);
    const before = await a.item(id);
    await a.sync();
    await b.sync();
    expect(await a.item(id)).toEqual(before);
    expect(a.changes()).toHaveLength(6);
    await expectSame(a, b, id);
  });

  test('data from a newer version is not touched', async () => {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA user_version = 99');
    await expect(LocalStore.open(toSql(db), { now: Date.now, randomBytes: () => new Uint8Array(10) })).rejects.toThrow('newer version');
  });
});

describe('the browser', () => {
  test('a phone and a browser see each other’s edits', async () => {
    const [a, browser] = [await Device.start(), openBrowser()];
    const id = await a.add('Office rental', 8000);
    await a.sync();
    expect(await browser.list('income_item')).toEqual([{ id, name: 'Office rental', amount: crowns(8000) }]);

    await browser.save([{ kind: 'income_item', id, fields: { amount: crowns(9000) } }]);
    await browser.save([{ kind: 'income_item', id, deleted: true }]);
    expect(await browser.list('income_item')).toEqual([]);
    await a.sync();
    expect(await a.item(id)).toMatchObject({ deleted: true, amount: crowns(9000), olderAmounts: [crowns(8000)] });
    await expectServerAgrees(a);
  });

  test('spending syncs like income, although its “group” is a word of SQL', async () => {
    const [a, browser] = [await Device.start(), openBrowser()];
    const rent: Edit = {
      kind: 'spending_item',
      id: newId(),
      fields: { name: 'Rent', group: 'Home', currency: 'CZK', amount: { ...crowns(19_500), changes: [{ from: '2027-07', ...crowns(21_000) }] }, schedule: { kind: 'repeat', every: 1, from: '2027-01' } },
    };
    await a.store.save([rent]);
    await a.sync();
    expect(await browser.list('spending_item')).toEqual([{ id: rent.id, ...rent.fields }]);
    await browser.save([{ kind: 'spending_item', id: rent.id, fields: { group: 'Everyday' } }]);
    await a.sync();
    expect(await a.store.list('spending_item')).toEqual([{ id: rent.id, ...rent.fields, group: 'Everyday' }]);
    expect(await a.store.history('spending_item', rent.id)).toMatchObject([{ field: 'group', value: 'Home' }]);
    // The category is saved too, because an end doesn't tell it.
    await a.store.save([{ kind: 'spending_item', id: rent.id, fields: { oneTime: true } }]);
    await a.sync();
    expect(await browser.list('spending_item')).toEqual([{ id: rent.id, ...rent.fields, group: 'Everyday', oneTime: true }]);
  });

  test('a postponed payment comes back as it was saved, all of it or a part', async () => {
    const [a, browser] = [await Device.start(), openBrowser()];
    const moves = (['all', 20_000_00] as const).map((part, i) => ({ id: uuidv7(Date.now() + i, random(10)), itemId: 'item', month: '2027-12', part, to: '2028-01' }));
    await a.store.save(moves.map(({ id, ...fields }) => ({ kind: 'postponement', id, fields })));
    await a.sync();
    expect(await a.store.list('postponement')).toEqual(moves);
    expect(await browser.list('postponement')).toEqual(moves);
  });

  test('edits of a phone and a browser follow the same conflict rule', async () => {
    const [a, browser] = [await Device.start(), openBrowser()];
    const id = await a.add('Office rental', 8000);
    await a.sync();
    await a.edit(id, { name: 'From the phone', amount: crowns(1) });
    await browser.save([{ kind: 'income_item', id, fields: { amount: crowns(2) } }]);
    await a.sync();
    expect(await a.item(id)).toMatchObject({ name: 'From the phone', amount: crowns(2) });
    await expectServerAgrees(a);
  });

  test('several objects are saved together, or not at all', async () => {
    const browser = openBrowser();
    const [one, two] = [newId(), newId()];
    const fields = { name: 'Good', amount: crowns(1) };
    const broken = { kind: 'income_item', id: two, fields: { amount: 1.5 } } as unknown as Edit;
    await expect(browser.save([{ kind: 'income_item', id: one, fields }, broken])).rejects.toThrow('Reload');
    expect(await browser.list('income_item')).toEqual([]);
    expect(await onServer()).toEqual([]);

    await browser.save([one, two].map((id) => ({ kind: 'income_item', id, fields })));
    expect(await browser.list('income_item')).toHaveLength(2);
  });

  test('a save whose answer is lost is sent again, and saved once', async () => {
    let requests = 0;
    const browser = openBrowser((request, send) => (requests++ === 0 ? answerLost(request, send) : send()));
    await browser.save([{ kind: 'income_item', id: newId(), fields: { name: 'Bonus' } }]);
    expect(requests).toBe(2);
    expect(await onServer()).toHaveLength(1);
  });

  test('without a connection it says so, and recovers', async () => {
    let network = offline;
    const browser = openBrowser((request, send) => network(request, send));
    let changes = 0;
    browser.subscribe(() => changes++);
    await expect(browser.save([{ kind: 'income_item', id: newId(), fields: { name: 'Lost' } }])).rejects.toThrow('no connection');
    expect(await browser.status()).toMatchObject({ kind: 'offline' });
    network = online;
    const before = changes;
    await browser.sync();
    expect(await browser.status()).toEqual({ kind: 'online' });
    expect(changes).toBe(before + 1);
    await browser.sync(); // Nothing is new, so the screen isn't told to read again.
    expect(changes).toBe(before + 1);
  });

  test('a text that is too long or can’t be stored is refused with a reason', async () => {
    const browser = openBrowser();
    const save = (name: string) => browser.save([{ kind: 'income_item', id: newId(), fields: { name } }]);
    await expect(save('x'.repeat(20_000))).rejects.toThrow('too long');
    await expect(save('a\u0000b')).rejects.toThrow('can’t be saved');
    await save('Příjem 💰 \\u0000 "quoted"');
    expect((await browser.list('income_item'))[0]!.name).toBe('Příjem 💰 \\u0000 "quoted"');
  });
});

describe('the server', () => {
  test('agrees with the devices after many random edits', async () => {
    const devices = [await Device.start(), await Device.start(), await Device.start()];
    const browser = openBrowser();
    const ids = Array.from({ length: 5 }, newId);
    const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)]!;
    const edit = (): Edit => ({
      kind: 'income_item',
      id: pick(ids),
      ...pick([{ fields: { name: `Name ${Math.random()}` } }, { fields: { amount: crowns(Math.floor(Math.random() * 100)) } }, { deleted: true }, { deleted: false }]),
    });
    // Clocks that jump, so that many edits get the same or a wrong time.
    for (const device of devices) device.clock = () => Date.now() + pick([-YEAR, 0, 0, 0, YEAR]);
    for (let i = 0; i < 150; i++) {
      const device = pick(devices);
      if (Math.random() < 0.2) await browser.save([edit(), edit()]);
      else await device.store.save([edit(), edit()]);
      if (Math.random() < 0.3) await device.sync();
    }
    for (const device of [...devices, ...devices]) await device.sync();
    for (const device of devices) await expectServerAgrees(device);
    expect(devices[1]!.changes().map((c) => c.id)).toEqual(devices[0]!.changes().map((c) => c.id));
  });

  test('numbers changes in order when many devices send at once', async () => {
    const devices = await Promise.all(Array.from({ length: 8 }, () => Device.start()));
    for (const device of devices) device.network = online;
    const reader = await Device.start();
    const id = newId();
    let sending = true;
    const reading = (async () => {
      while (sending) await reader.sync();
    })();
    await Promise.all(
      devices.map(async (device, d) => {
        for (let i = 0; i < 15; i++) await device.store.save([{ kind: 'income_item', id, fields: { name: `${d}-${i}` } }]);
        await device.sync();
      }),
    );
    sending = false;
    await reading;
    await reader.sync();
    expect((await onServer()).map((change) => change.seq)).toEqual(Array.from({ length: 120 }, (_, i) => i + 1));
    expect(reader.changes()).toHaveLength(120); // It read all the time, and missed nothing.
    await expectServerAgrees(reader);
  });

  test('makes the objects again when it learns a new field', async () => {
    const { a, id } = await twoDevices();
    await a.edit(id, { name: 'Desk rental' });
    await a.sync();
    await server.stop();
    await server.query('DELETE FROM objects');
    await server.query(`UPDATE meta SET value = '{}' WHERE name = 'kinds'`); // As if saved by an older version.
    await server.start();
    await expectServerAgrees(a);
  });

  test('does not start on a database from a newer version', async () => {
    await server.stop();
    await server.query(`UPDATE meta SET value = '99' WHERE name = 'version'`);
    await expect(server.start()).rejects.toThrow('did not start');
  });

  test('stops although a browser keeps a connection it never used', async () => {
    const unused = connect(server.port, 'localhost').on('error', () => {});
    await new Promise((resolve) => unused.once('connect', resolve));
    await server.query('SELECT 1'); // Time for the server to accept it.
    const started = Date.now();
    await server.stop();
    expect(Date.now() - started).toBeLessThan(6_000);
    unused.destroy();
  });

  test('never splits an edit over two pages', async () => {
    const store = await ServerStore.open(server.databaseUrl, { now: Date.now, randomBytes: random });
    try {
      const changes = ['a', 'b', 'b', 'b', 'c'].map((editId) => ({ ...valid(), editId }));
      await store.append(server.userId, changes);
      const page = async (after: number, limit: number) => {
        const { changes, hasMore } = await store.after(server.userId, after, limit);
        return [changes.map((change) => change.editId).join(''), hasMore];
      };
      expect(await page(0, 3)).toEqual(['a', true]); // b would be cut, so only a.
      expect(await page(1, 3)).toEqual(['bbb', true]);
      expect(await page(1, 4)).toEqual(['bbbc', false]);
      expect(await page(1, 2)).toEqual(['bb', true]); // b can't fit, but the reader must still get further.
    } finally {
      await store.close();
    }
  });

  test('keeps the users apart', async () => {
    const clock = { now: Date.now, randomBytes: random };
    const store = await ServerStore.open(server.databaseUrl, clock);
    try {
      const { id: other } = (await store.addAccount({ email: 'other@example.com', password: '', onlyFirst: false })) as { id: string };
      const [a, id] = [await Device.start(), newId()];
      // The same object and change ids for both, to be sure that the user is a part of every key.
      await a.store.save([{ kind: 'income_item', id, fields: { name: 'Mine' } }]);
      await a.sync();
      const mine = (await store.after(server.userId, 0, 10)).changes;
      await store.append(other, mine.map((change) => ({ ...change, value: 'Theirs' })));
      expect(await store.list(other, 'income_item', false)).toEqual([{ id, fields: { name: 'Theirs' } }]);
      expect(await store.list(server.userId, 'income_item', false)).toEqual([{ id, fields: { name: 'Mine' } }]);
      await store.save(other, newId(), [{ kind: 'income_item', id, deleted: true }]);
      expect(await store.lastSeq(server.userId)).toBe(1);
      expect(await store.history(server.userId, 'income_item', id)).toEqual([]);
      expect((await store.after(server.userId, 0, 10)).changes).toEqual(mine);
      await expect(store.save(randomUUID(), newId(), [{ kind: 'income_item', id, deleted: true }])).rejects.toThrow('no such user');
    } finally {
      await store.close();
    }
  });

  const valid = () => ({
    id: newId(), editId: 'e', entity: 'income_item', entityId: newId(), field: 'name', value: 'x', editedAt: 1, deviceId: 'd',
  });
  test.each<[string, object]>([
    ['id in capitals', { id: newId().toUpperCase() }],
    ['no editId', { editId: undefined }],
    ['no value', { value: undefined }],
    ['value too large', { value: 'x'.repeat(17_000) }],
    ['character that Postgres refuses', { value: { a: ['\u0000'] } }],
    ['half a character', { value: '\ud83d' }],
    ['time as text', { editedAt: '1' }],
    ['negative time', { editedAt: -1 }],
    ['long field name', { field: 'x'.repeat(65) }],
  ])('refuses a change with a wrong shape: %s', async (_, wrong) => {
    const send = (changes: unknown) => server.post('/changes', { changes }, server.signedIn);
    const answer = await send([valid(), { ...valid(), ...wrong }]);
    expect(answer.status).toBe(400);
    expect((await answer.json()).message).toMatch(/^Change 2: /);
    expect(await onServer()).toEqual([]);
    expect((await send([valid(), { ...valid(), value: null }])).status).toBe(200);
    expect(await onServer()).toHaveLength(2);
  });

  test('refuses changes from another website, and serves the app', async () => {
    const send = (headers: Record<string, string>) =>
      server.post('/edits', { editId: newId(), edits: [] }, { ...server.signedIn, ...headers }).then((answer) => answer.status);
    expect(await send({ 'Sec-Fetch-Site': 'cross-site' })).toBe(403);
    expect(await send({ Origin: 'https://example.com' })).toBe(403);
    expect(await send({ Origin: server.url })).toBe(200);
    expect(await send({})).toBe(200);

    const get = (path: string) => fetch(server.url + path);
    expect(await (await get('/income')).text()).toContain('<div id="root">');
    const script = /src="([^"]+)"/.exec(await (await get('/')).text())![1]!;
    const file = await get(script);
    expect(file.headers.get('cache-control')).toContain('immutable');
    await file.arrayBuffer(); // Read to the end, or the server would wait for it when it closes.
    for (const missing of ['/missing.js', '/api/v1/missing', '/api/missing', '/../server.cjs']) expect((await get(missing)).status).toBe(404);
  });
});

describe('a backup', () => {
  const objects = async () => {
    const browser = openBrowser();
    return JSON.stringify(await Promise.all(kinds.map((kind) => browser.list(kind))));
  };
  const restore = (changes: unknown) => server.post('/backup', { changes }, server.signedIn);
  const all = async () => (await onServer()).map(({ seq, ...change }) => change);

  test('brings back exactly what there was, also on the devices', async () => {
    const { a, id } = await twoDevices();
    const browser = openBrowser();
    const [stays, goes] = [newId(), newId()];
    await browser.save([
      { kind: 'spending_item', id: stays, fields: { name: 'Rent' } },
      { kind: 'spending_item', id: goes, fields: { name: 'Gone before' } },
      { kind: 'settings', id: SETTINGS_ID, fields: { taxSetups: [] } },
    ]);
    await browser.save([{ kind: 'spending_item', id: goes, deleted: true }]);
    const [backup, before] = [await all(), await objects()];

    await browser.save([
      { kind: 'income_item', id, fields: { name: 'Changed' } },
      { kind: 'spending_item', id: stays, deleted: true },
      { kind: 'spending_item', id: goes, deleted: false },
      { kind: 'spending_item', id: newId(), fields: { name: 'New' } },
      // Something that the backup doesn't have, in an object that it has.
      { kind: 'settings', id: SETTINGS_ID, fields: { start: { month: '2027-01', minor: 5 } } },
    ]);
    await a.sync();
    expect(await objects()).not.toBe(before);
    expect((await restore(backup)).status).toBe(200);
    expect(await objects()).toBe(before);
    await a.sync();
    await expectServerAgrees(a);
    expect(await a.store.list('settings')).toEqual([{ id: SETTINGS_ID, taxSetups: [], start: undefined }]);

    const count = (await onServer()).length;
    expect((await restore(backup)).status).toBe(200); // Again changes nothing.
    expect(await onServer()).toHaveLength(count);
  });

  test('moves everything to another account, and replaces what is there', async () => {
    const browser = openBrowser();
    const ids = Array.from({ length: 700 }, newId);
    for (let i = 0; i < ids.length; i += 200) await browser.save(ids.slice(i, i + 200).map((id) => ({ kind: 'income_item', id, fields: { name: id } })));
    const [backup, before] = [await all(), await objects()];
    const other = await TestServer.start();
    try {
      const inOther = createApi(other.url, (request) => {
        request.headers.set('Authorization', other.signedIn.Authorization);
        return fetch(request);
      });
      const there = new RemoteStore(inOther, { now: Date.now, randomBytes: random });
      const mine = Array.from({ length: 600 }, newId);
      for (let i = 0; i < mine.length; i += 300) await there.save(mine.slice(i, i + 300).map((id) => ({ kind: 'spending_item', id, fields: { name: 'Old' } })));
      expect((await other.post('/backup', { changes: backup }, other.signedIn)).status).toBe(200);
      expect(JSON.stringify(await Promise.all(kinds.map((kind) => there.list(kind))))).toBe(before);
      expect(await there.list('spending_item', { deleted: true })).toHaveLength(600);
    } finally {
      await other.remove();
    }
  });

  test('that is damaged changes nothing', async () => {
    const { id } = await twoDevices();
    const before = await onServer();
    const good = { ...(await all())[0]!, id: newId(), value: 'From the backup' };
    for (const changes of [[], [good, { ...good, id: 'x' }], 'x', undefined]) expect((await restore(changes)).status).toBe(400);
    expect(await onServer()).toEqual(before);
    expect((await restore([good, good])).status).toBe(200); // The same change twice is only one.
    expect((await openBrowser().list('income_item')).map((item) => item.id)).toEqual([id]);
  });
});

test('the app and the server accept the same values', () => {
  const changing = (changes: unknown) => ({ minor: 1, changes });
  const july = { from: '2027-07', minor: 5 };
  const yearly = (months: unknown) => ({ kind: 'months', months, from: '2027-01' });
  const repeat = (more: object) => ({ kind: 'repeat', every: 1, from: '2027-01', ...more });
  const right = {
    amount: [{ minor: -1 }, { minor: 2 ** 53 - 1 }, changing([]), changing([july, { from: '2028-01', minor: -5 }])],
    schedule: [repeat({}), repeat({ every: 3, to: '2028-12' }), yearly([1, 12]), { ...yearly([4]), to: '2028-12' }, { kind: 'once', month: '2027-10' }],
    reachesBank: [true, false],
    name: ['', 'x'],
  };
  const wrong = [
    1, 1.5, [], {}, [1], 'fixed', { kind: 'other' }, { kind: null }, { minor: null }, { minor: '1' }, { minor: 1.5 }, { minor: 2 ** 53 }, { changes: [july] },
    changing(null), changing({}), changing('x'), changing([1]), changing([null]), changing([[]]), changing([{ from: '2027-07' }]), changing([{ minor: 5 }]),
    changing([{ ...july, minor: 1.5 }]), changing([{ ...july, minor: '5' }]), changing([{ ...july, from: '2027-13' }]), changing([july, 'x']),
    repeat({ every: 0 }), repeat({ every: 1.5 }), repeat({ every: '1' }), repeat({ from: '2027-13' }), repeat({ from: '2027-00' }), repeat({ from: '2027-1' }),
    yearly([]), yearly([0]), yearly([13]), yearly([1.5]), yearly(['1']), yearly([4, null]), yearly(4), yearly({}), yearly(undefined), { ...yearly([4]), to: 1 }, { ...yearly([4]), from: null },
    repeat({ from: undefined }), repeat({ to: null }), repeat({ to: '2027-01-01' }), { kind: 'once' }, { kind: 'once', month: 202701 }, { kind: 'once', month: '2027-19' },
  ];
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE changes (field TEXT, value TEXT)');
  const inSql = (field: string, value: unknown, kind: Kind = 'income_item') => {
    db.exec('DELETE FROM changes');
    db.prepare('INSERT INTO changes VALUES (?, ?)').run(field, JSON.stringify(value));
    return db.prepare(`SELECT 1 FROM changes WHERE ${validChange(kind)}`).all().length === 1;
  };
  for (const [field, values] of Object.entries(right)) {
    for (const value of values) {
      expect([field, value, isValid('income_item', field, value), inSql(field, value)]).toEqual([field, value, true, true]);
    }
    for (const value of wrong.filter((value) => field !== 'name' || typeof value !== 'string')) {
      expect([field, value, isValid('income_item', field, value), inSql(field, value)]).toEqual([field, value, false, false]);
    }
  }
  for (const value of [0, 1, 12, -1, 13, 1.5, '1', true, [1], {}]) {
    const right = value === 0 || value === 1 || value === 12;
    expect([value, isValid('income_stream', 'paidAfter', value), inSql('paidAfter', value, 'income_stream')]).toEqual([value, right, right]);
  }

  const both = (kind: Kind, field: string, value: unknown) => [field, value, isValid(kind, field, value), inSql(field, value, kind)];
  const rule = { key: 'tax', name: 'Tax', amount: { kind: 'fixed', minor: 1 }, per: 'month', collected: 'by_you', dueDay: 20 };
  const taxes = (more: object) => ({ values: [], rules: [], ...more });
  const withRule = (more: object) => taxes({ rules: [rule, { ...rule, ...more }] });
  const rightTaxes = [
    taxes({}), taxes({ yearlyIncomeLimit: 0 }), taxes({ values: [{ key: 'a', expression: '' }] }), withRule({}), withRule({ per: 'year', dueDay: 31, dueMonth: 12 }),
    withRule({ amount: { kind: 'formula', expression: 'income * 15%' }, collected: 'before_payout', dueDay: 1, dueMonth: 1 }),
    ...Object.values(taxTemplates).map(({ values, rules, ...more }) => ({ values, rules, ...('yearlyIncomeLimit' in more && { yearlyIncomeLimit: more.yearlyIncomeLimit }) })),
  ];
  const wrongTaxes = [
    ...wrong, taxes({ values: undefined }), taxes({ rules: undefined }), taxes({ values: {} }), taxes({ rules: 'x' }), taxes({ yearlyIncomeLimit: -1 }), taxes({ yearlyIncomeLimit: null }), taxes({ yearlyIncomeLimit: 1.5 }),
    taxes({ values: [1] }), taxes({ values: [null] }), taxes({ values: [[]] }), taxes({ values: [{ key: 'a' }] }), taxes({ values: [{ key: 1, expression: '' }] }), taxes({ rules: [null] }), taxes({ rules: ['x'] }),
    ...['key', 'name', 'amount', 'per', 'collected', 'dueDay'].flatMap((field) => [undefined, null, 1.5, [], {}, 'other'].filter((value) => typeof value !== 'string' || (field !== 'key' && field !== 'name')).map((value) => withRule({ [field]: value }))),
    withRule({ amount: { kind: 'fixed' } }), withRule({ amount: { kind: 'fixed', minor: 1.5 } }), withRule({ amount: { kind: 'formula', minor: 1 } }), withRule({ amount: { kind: 'formula', expression: 1 } }), withRule({ amount: { kind: 1, minor: 1 } }),
    withRule({ dueDay: 0 }), withRule({ dueDay: 32 }), withRule({ dueMonth: 0 }), withRule({ dueMonth: 13 }), withRule({ dueMonth: null }), withRule({ dueMonth: '4' }),
  ];
  for (const value of rightTaxes) expect(both('tax_setup', 'taxes', value)).toEqual(['taxes', value, true, true]);
  for (const value of wrongTaxes) expect(both('tax_setup', 'taxes', value)).toEqual(['taxes', value, false, false]);
  // null takes the value away.
  for (const [kind, fields] of Object.entries(KINDS)) for (const field of Object.keys(fields)) expect(both(kind as Kind, field, null)).toEqual([field, null, true, true]);
  expect(both('settings', 'deleted', null)).toEqual(['deleted', null, false, false]);
  const use = { from: '2027-01', setupId: 'a' };
  for (const value of [[], [use], [use, { ...use, from: '2028-01' }]]) expect(both('settings', 'taxSetups', value)).toEqual(['taxSetups', value, true, true]);
  for (const value of [1, 'x', {}, use, [1], [null], [[]], [{}], [{ from: '2027-01' }], [{ ...use, setupId: 1 }], [{ ...use, from: '2027-13' }], [use, 'x']]) {
    expect(both('settings', 'taxSetups', value)).toEqual(['taxSetups', value, false, false]);
  }
  for (const value of [{ month: '2027-01', minor: 0 }, { month: '2027-12', minor: -5 }]) expect(both('settings', 'start', value)).toEqual(['start', value, true, true]);
  for (const value of [1, 'x', [], {}, { month: '2027-01' }, { minor: 1 }, { month: '2027-13', minor: 1 }, { month: '2027-01', minor: 1.5 }, { month: '2027-01', minor: '1' }]) {
    expect(both('settings', 'start', value)).toEqual(['start', value, false, false]);
  }
  for (const value of [0, -5, 2 ** 53 - 1, 2 ** 53, 1.5, '1', true, {}, []]) {
    const right = value === 0 || value === -5 || value === 2 ** 53 - 1;
    expect(both('savings_move', 'minor', value)).toEqual(['minor', value, right, right]);
  }
  for (const value of [{ set: 0 }, { set: -5 }, { by: -5 }, { by: 2 ** 53 - 1 }]) expect(both('correction', 'amount', value)).toEqual(['amount', value, true, true]);
  for (const value of [1, 'x', [], {}, { set: 1, by: 1 }, { set: 1, by: null }, { set: null, by: 1 }, { set: 1.5 }, { by: '1' }, { by: 2 ** 53 }, { set: null }]) {
    expect(both('correction', 'amount', value)).toEqual(['amount', value, false, false]);
  }
  const line = { name: 'World', share: 60, yearlyReturn: 0.085 };
  const auto = (more: object) => ({ currency: 'EUR', monthly: 200_00, day: 5, goal: 100_000_00, until: '2040-02-29', split: [line], ...more });
  const withOverride = (more: object) => auto({ overrides: [{ from: '2027-01', monthly: 1 }, { from: '2027-05', monthly: 300_00, ...more }] });
  const withLine = (more: object) => auto({ split: [line, { ...line, ...more }] });
  for (const value of [auto({}), auto({ split: [] }), auto({ monthly: 0, goal: 0, day: 28 }), withLine({ share: 100, yearlyReturn: 0 }), auto({ invested: { minor: 0, on: '2026-12-29' } }), auto({ from: '2027-04' }), auto({ overrides: [] }), withOverride({}), withOverride({ to: '2027-05', monthly: 0 }), withOverride({ to: '2028-01' }), withLine({ yearlyReturn: -0.5 }), withLine({ share: 1, yearlyReturn: 2 })]) {
    expect(both('settings', 'autoInvest', value)).toEqual(['autoInvest', value, true, true]);
  }
  for (const value of [
    1, 'x', [], {}, ...['currency', 'monthly', 'day', 'goal', 'until', 'split'].flatMap((field) => [undefined, null, 1.5, {}, true].map((wrong) => auto({ [field]: wrong }))),
    auto({ day: 0 }), auto({ day: 29 }), ...[null, 1, {}, '2027', '2027-13'].flatMap((wrong) => [auto({ from: wrong }), auto({ overrides: wrong }), withOverride({ from: wrong }), withOverride({ to: wrong })]),
    auto({ overrides: [1] }), auto({ overrides: [null] }), withOverride({ from: undefined }), withOverride({ to: '2027-04' }), ...[undefined, null, -1, 1.5, '1'].map((monthly) => withOverride({ monthly })), auto({ monthly: -1 }), auto({ until: '2039-02-29' }), auto({ until: '2039-13-01' }), auto({ until: '2039-02' }), auto({ until: '2039-02-01T00:00' }), auto({ split: [1] }), auto({ split: [null] }),
    ...[null, 1, {}, [], { minor: 1 }, { minor: -1, on: '2026-12-29' }, { minor: 1.5, on: '2026-12-29' }, { minor: 1, on: '2026-02-30' }, { minor: 1, on: '2026-12' }].map((invested) => auto({ invested })),
    withLine({ name: 1 }), withLine({ share: 0 }), withLine({ share: 101 }), withLine({ share: 1.5 }), withLine({ share: '5' }), withLine({ yearlyReturn: -1 }), withLine({ yearlyReturn: '0.1' }), withLine({ yearlyReturn: null }),
  ]) {
    expect(both('settings', 'autoInvest', value)).toEqual(['autoInvest', value, false, false]);
  }
  for (const value of ['2027-01', '2027-13', '2027', 'all', 202701, {}, []]) expect(both('postponement', 'to', value)).toEqual(['to', value, value === '2027-01', value === '2027-01']);
  for (const value of ['all', 1, 2 ** 53 - 1, 0, -1, 1.5, 2 ** 53, '1', true, {}, []]) {
    const right = value === 'all' || value === 1 || value === 2 ** 53 - 1;
    expect(both('postponement', 'part', value)).toEqual(['part', value, right, right]);
  }
});
