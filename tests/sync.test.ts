// The sync rules, tested with the real store of the app and the real server.
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { createApi } from '@love/api-client';
import { DELETED, INCOME, incomeItems, uuidv7, type IncomeItem } from '@love/core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { Store, type StoreOptions } from '../apps/app/src/data/store';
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
  store!: Store;
  #file = join(folder, `${randomUUID()}.db`);
  #db: DatabaseSync | undefined;

  static async start(): Promise<Device> {
    const device = new Device();
    await device.restart();
    return device;
  }

  /** Closes the app and opens it again with the same data. */
  async restart() {
    this.#db?.close();
    const db = new DatabaseSync(this.#file);
    this.#db = db;
    const options: StoreOptions = {
      api: createApi(server.url, (request) => this.network(request, () => fetch(request))),
      now: () => this.clock(),
      randomBytes: (count) => new Uint8Array(randomBytes(count)),
    };
    this.store = await Store.open(
      {
        exec: async (source) => db.exec(source),
        run: async (source, values) => void db.prepare(source).run(...values),
        all: async <Row>(source: string, values: (string | number | null)[]) =>
          db.prepare(source).all(...values) as Row[],
      },
      options,
    );
  }

  async add(name: string, whole: number): Promise<string> {
    const id = uuidv7(Date.now(), new Uint8Array(randomBytes(10)));
    await this.edit(id, { name, amount: crowns(whole) });
    return id;
  }

  async edit(entityId: string, fields: Record<string, unknown>, key: string = randomUUID()) {
    await this.store.save({ key, entity: INCOME, entityId, fields });
    await pause(); // So that edits made one after the other have different times.
  }

  async sync() {
    this.network = online;
    await this.store.sync(); // One may be running already, from the last save.
    await this.store.sync();
    this.network = offline;
  }

  async item(id: string): Promise<IncomeItem> {
    const found = incomeItems((await this.store.load()).changes).find((item) => item.id === id);
    if (!found) throw new Error('This device does not have the item');
    return found;
  }

  async status() {
    return (await this.store.load()).status;
  }
}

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
    await a.edit(id, { [DELETED]: true });
    await b.edit(id, { name: 'Desk rental' });
    await b.sync();
    await a.sync();
    await b.sync();
    expect(await b.item(id)).toMatchObject({ deleted: true, name: 'Desk rental' });
    await expectSame(a, b, id);

    await b.edit(id, { [DELETED]: false });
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
    // More than two batches to send, and more than one page to fetch.
    await Promise.all(Array.from({ length: 600 }, (_, i) => a.store.save({ key: `${i}`, entity: INCOME, entityId: id, fields: { amount: crowns(i) } })));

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
    const [first, second] = [(await a.store.load()).changes, (await b.store.load()).changes];
    expect(first).toHaveLength(602);
    const byId = (x: { id: string }, y: { id: string }) => (x.id < y.id ? -1 : 1);
    expect(second.sort(byId)).toEqual(first.sort(byId));
    expect((await b.item(id)).amount).toEqual(crowns(599));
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

  test('a save of two fields is all or nothing', async () => {
    const a = await Device.start();
    const id = await a.add('Bonus', 100);
    const impossible = { toJSON: () => { throw new Error('no'); } };
    await expect(a.edit(id, { name: 'New', amount: impossible })).rejects.toThrow('no');
    expect(await a.item(id)).toMatchObject({ name: 'Bonus', amount: crowns(100) });
  });

  test('the status says when the server refuses, and the data stays', async () => {
    const a = await Device.start();
    const id = await a.add('x'.repeat(20_000), 100);
    a.network = online;
    await a.store.sync();
    await a.store.sync();
    expect(await a.status()).toMatchObject({ kind: 'failed', message: expect.stringContaining('value is larger') });
    expect((await a.item(id)).amount).toEqual(crowns(100));
  });
});
