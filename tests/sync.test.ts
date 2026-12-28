// The sync rules, tested with the real store of the app and the real server.
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { createApi } from '@love/api-client';
import { uuidv7, type Edit, type Objects } from '@love/core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { LocalStore } from '../apps/app/src/data/local';
import { MIGRATIONS } from '../apps/app/src/data/migrations';
import type { Sql } from '../apps/app/src/data/sql';
import { SyncedStore } from '../apps/app/src/data/synced';
import { TestServer } from './server';

const YEAR = 365 * 24 * 60 * 60 * 1000;
const crowns = (whole: number) => ({ minor: whole * 100, currency: 'CZK' });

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
    const api = createApi(server.url, (request) => this.network(request, () => fetch(request)));
    this.store = new SyncedStore(local, api);
  }

  async add(name: string, whole: number): Promise<string> {
    const id = uuidv7(Date.now(), new Uint8Array(randomBytes(10)));
    await this.edit(id, { name, amount: crowns(whole) });
    return id;
  }

  async edit(id: string, { deleted, ...fields }: Partial<Objects['income_rule']> & { deleted?: boolean }, editId?: string) {
    await this.store.save([{ kind: 'income_rule', id, fields, deleted }], editId);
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
      const found = (await this.store.list('income_rule', { deleted })).find((item) => item.id === id);
      if (!found) continue;
      const older = await this.store.history('income_rule', id);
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

const onServer = async () => (await (await fetch(`${server.url}/api/v1/changes`)).json()).changes as { id: string; seq: number }[];

/** Two devices that both have the same item. */
async function twoDevices() {
  const [a, b] = [await Device.start(), await Device.start()];
  const id = await a.add('Office rental', 8000);
  await a.sync();
  await b.sync();
  return { a, b, id };
}

async function expectSame(a: Device, b: Device, id: string) {
  expect(await a.item(id)).toEqual(await b.item(id));
}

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
    for (let i = 0; i < 1100; i++) await a.store.save([{ kind: 'income_rule', id, fields: { amount: crowns(i) } }]);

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
    expect(await onServer()).toHaveLength(500);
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
  test('saving again with the same key changes nothing', async () => {
    const a = await Device.start();
    const id = await a.add('Bonus', 100);
    await a.edit(id, { name: 'New' }, 'same-key');
    await a.edit(id, { name: 'New' }, 'same-key');
    expect((await a.item(id)).olderNames).toEqual(['Bonus']);
  });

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
      if (broken && source.includes('INSERT OR REPLACE INTO income_rule')) throw new Error('disk full');
      return sql.run(source, values);
    };
    const store = await LocalStore.open({ ...sql, run }, { now: Date.now, randomBytes: (n) => new Uint8Array(randomBytes(n)) });
    const id = uuidv7(Date.now(), new Uint8Array(10));
    await store.save([{ kind: 'income_rule', id, fields: { name: 'Before' } }]);
    broken = true;
    await expect(store.save([{ kind: 'income_rule', id, fields: { name: 'After' } }])).rejects.toThrow('disk full');
    expect(await store.list('income_rule')).toMatchObject([{ name: 'Before' }]);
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
      { kind: 'income_rule', id, fields: { amuont: crowns(1) } },
      // @ts-expect-error An amount needs a currency.
      { kind: 'income_rule', id, fields: { amount: 1 } },
      // @ts-expect-error There is no such kind.
      { kind: 'incme', id, fields: {} },
    ];
    expect(wrong).toHaveLength(3); // The check is done by the compiler, see scripts/test.mjs.
  });
});

describe('edits to several objects', () => {
  const newIds = (count: number) => Array.from({ length: count }, () => uuidv7(Date.now(), new Uint8Array(randomBytes(10))));
  const rename = (ids: string[], name: string): Edit[] => ids.map((id) => ({ kind: 'income_rule', id, fields: { name } }));

  test('another device never has a part of one, whatever the size and wherever the connection drops', async () => {
    const [a, b] = [await Device.start(), await Device.start()];
    // Edits of 7 and 300 changes don't fit evenly in batches and pages of 500.
    const [small, large] = [newIds(7), newIds(300)];
    a.network = offline;
    for (let i = 0; i < 80; i++) await a.store.save(rename(small, `Small ${i}`));
    for (let i = 0; i < 5; i++) await a.store.save(rename(large, `Large ${i}`));

    let steps = 0;
    const check = async () => {
      const names = new Map((await b.store.list('income_rule')).map((item) => [item.id, item.name]));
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
    expect((await b.store.list('income_rule')).map((item) => item.name).sort()).toEqual(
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
    expect(await store.list('income_rule')).toMatchObject([{ name: 'Mine' }]);
    await store.markSent([mine!], [{ id: mine!.id, seq: 2, editedAt: 3000 }]);
    expect(await store.list('income_rule')).toMatchObject([{ name: 'Theirs' }]);
  });

  test('more than fits in one request is refused', async () => {
    const a = await Device.start();
    await expect(a.store.save(rename(newIds(501), 'x'))).rejects.toThrow('at most 500');
    expect(await a.store.list('income_rule')).toEqual([]);
  });
});

describe('updating the app', () => {
  test('data from the first version stays, and what was waiting is sent', async () => {
    const a = await Device.start();
    const old = new DatabaseSync(join(folder, `${randomUUID()}.db`));
    old.exec(MIGRATIONS[0]!);
    const [item, change] = [uuidv7(1000, new Uint8Array(10)), (n: number) => uuidv7(n, new Uint8Array(randomBytes(10)))];
    const insert = old.prepare('INSERT INTO changes VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    insert.run(change(1), 'one:name', 'income_rule', item, 'name', '"Bonus"', 1, 'd', null);
    insert.run(change(1), 'one:amount', 'income_rule', item, 'amount', '{"minor":100,"currency":"CZK"}', 1, 'd', null);
    insert.run(change(2), null, 'income_rule', item, 'name', '"From elsewhere"', 2, 'e', 7);

    const store = await LocalStore.open(toSql(old), { now: Date.now, randomBytes: (n) => new Uint8Array(randomBytes(n)) });
    expect(await store.list('income_rule')).toEqual([{ id: item, name: 'From elsewhere', amount: { minor: 100, currency: 'CZK' } }]);
    const waiting = await store.waiting();
    expect(waiting.map((c) => [c.editId, c.field])).toEqual([['one', 'name'], ['one', 'amount']]);
    await new SyncedStore(store, createApi(server.url)).sync();
    await a.sync();
    expect((await a.item(item)).name).toBe('Bonus');
  });

  test('tables of another shape are built again from the changes', async () => {
    const a = await Device.start();
    const id = await a.add('Bonus', 100);
    await a.edit(id, { name: 'Yearly bonus' });
    const before = await a.item(id);
    const db = new DatabaseSync(a.file);
    db.exec('DROP TABLE income_rule; CREATE TABLE income_rule (old TEXT); CREATE TABLE gone (old TEXT)');
    db.exec(`UPDATE meta SET value = '[["income_rule"],["gone"]]' WHERE name = 'tables'`);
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
      other('not_known_yet', 'name', 'x', 1), other('income_rule', 'color', 'red', 2),
      other('income_rule', 'amount', { minor: 1.5, currency: 'CZK' }, 3), other('income_rule', 'name', null, 4),
    ];
    const response = await fetch(`${server.url}/api/v1/changes`, { method: 'POST', body: JSON.stringify({ changes }) });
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
