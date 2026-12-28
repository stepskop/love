import type { AcceptedChange, Change, StoredChange } from '@love/api-client';
import { uuidv7, type Edit, type Kind, type OlderValue, type Stored } from '@love/core';

import { MIGRATIONS } from './migrations';
import type { Sql, SqlValue } from './sql';
import type { OwnStore, Status } from './store';
import { DELETED, kinds, NEWEST_FIRST, readFields, rebuild, refresh, TABLES, validChange } from './tables';

export interface Device {
  now: () => number;
  randomBytes: (count: number) => Uint8Array;
}

/** The server takes at most this many changes at once, and an edit is never split. */
const MOST_AT_ONCE = 500;
/** In bytes of JSON. The server refuses larger values, so they must not get into the queue. */
const LARGEST_VALUE = 16 * 1024;

/** The columns of a change, in the names that the API uses. */
const COLUMNS = `id, edit_id AS editId, entity, entity_id AS entityId, field, value, edited_at AS editedAt, device_id AS deviceId`;

/** Reads a list of changes from one JSON value. One statement for many rows is much faster in a browser. */
const FROM_JSON = `
  SELECT row.value ->> 'id', row.value ->> 'editId', row.value ->> 'entity', row.value ->> 'entityId',
    row.value ->> 'field', row.value -> 'value', row.value ->> 'editedAt', row.value ->> 'deviceId', row.value ->> 'seq'
  FROM json_each(?) AS row WHERE true`;

const INSERT = `INSERT INTO changes (id, edit_id, entity, entity_id, field, value, edited_at, device_id, seq) ${FROM_JSON}`;

/** Keeps everything on this device. The only code that writes to its database. */
export class LocalStore implements OwnStore {
  #last: Promise<unknown> = Promise.resolve();
  #listeners = new Set<() => void>();

  private constructor(
    private readonly sql: Sql,
    private readonly device: Device,
    private readonly deviceId: string,
  ) {}

  static async open(sql: Sql, device: Device): Promise<LocalStore> {
    const fresh = uuidv7(device.now(), device.randomBytes(10));
    const store = new LocalStore(sql, device, fresh);
    const deviceId = await store.#transaction(async () => {
      const [version] = await sql.all<{ user_version: number }>('PRAGMA user_version', []);
      const done = version?.user_version ?? 0;
      if (done > MIGRATIONS.length) throw new Error('This data was saved by a newer version of Love. Update the app.');
      for (const step of MIGRATIONS.slice(done)) await sql.exec(step);
      await sql.exec(`PRAGMA user_version = ${MIGRATIONS.length}`);

      const built = await store.#read('tables');
      if (built !== TABLES) {
        for (const statement of rebuild(built)) await sql.exec(statement);
        await store.#write('tables', TABLES);
      }
      const known = await store.#read('device_id');
      if (!known) await store.#write('device_id', fresh);
      return known ?? fresh;
    });
    return new LocalStore(sql, device, deviceId);
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  list<K extends Kind>(kind: K, { deleted = false } = {}): Promise<Stored<K>[]> {
    return this.#alone(async () => {
      const rows = await this.sql.all<Record<string, unknown>>(
        `SELECT * FROM ${kind} WHERE deleted = ? ORDER BY id`,
        [deleted ? 1 : 0],
      );
      return rows.map((row) => ({ id: row.id, ...readFields(kind, row) }) as Stored<K>);
    });
  }

  history<K extends Kind>(kind: K, id: string): Promise<OlderValue<K>[]> {
    return this.#alone(async () => {
      const rows = await this.sql.all<{ field: string; value: string; editedAt: number }>(
        `SELECT field, value, edited_at AS editedAt FROM (
           SELECT *, row_number() OVER (PARTITION BY field ORDER BY ${NEWEST_FIRST}) AS place
           FROM changes WHERE entity = ? AND entity_id = ? AND field <> ? AND (${validChange(kind)})
         ) WHERE place > 1 ORDER BY ${NEWEST_FIRST}`,
        [kind, id, DELETED],
      );
      return rows.map((row) => ({ ...row, value: JSON.parse(row.value) }) as OlderValue<K>);
    });
  }

  async save(edits: Edit[], editId = uuidv7(this.device.now(), this.device.randomBytes(10))): Promise<void> {
    const fields = edits.flatMap(({ kind, id, fields = {}, deleted }) =>
      Object.entries({ ...fields, ...(deleted !== undefined && { [DELETED]: deleted }) })
        .filter(([, value]) => value !== undefined)
        .map(([field, value]) => ({ entity: kind, entityId: id, field, value: value as unknown })),
    );
    if (fields.length === 0) return;
    if (fields.length > MOST_AT_ONCE) throw new Error(`Save at most ${MOST_AT_ONCE} values at once`);
    if (fields.some(({ value }) => byteLength(JSON.stringify(value)) > LARGEST_VALUE)) {
      throw new Error('This text is too long. Make it shorter.');
    }

    await this.#transaction(async () => {
      const [saved] = await this.sql.all(`SELECT 1 FROM changes WHERE edit_id = ? LIMIT 1`, [editId]);
      if (saved) return;
      const latest = await this.sql.all<{ place: number; editedAt: number }>(
        `SELECT listed.key AS place, max(edited_at) AS editedAt
         FROM json_each(?) AS listed JOIN changes
           ON entity = listed.value ->> 'entity' AND entity_id = listed.value ->> 'entityId' AND field = listed.value ->> 'field'
         GROUP BY listed.key`,
        [JSON.stringify(fields)],
      );
      const replaced = new Map(latest.map(({ place, editedAt }) => [Number(place), editedAt]));
      const changes = fields.map((field, place): Change => {
        // Normally the device's clock. If that clock is behind, the edit would look older than the
        // value on the screen and would be lost, so it is always placed after the value it replaces.
        const editedAt = Math.max(this.device.now(), (replaced.get(place) ?? 0) + 1);
        // The id is made from the same time as the edit. If the server brings two edits back to the
        // same moment, because this clock was ahead, the ids still put them in the right order.
        return { id: uuidv7(editedAt, this.device.randomBytes(10)), editId, ...field, editedAt, deviceId: this.deviceId };
      });
      await this.sql.run(INSERT, [JSON.stringify(changes)]);
      await this.#refresh(changes);
    });
    this.#changed();
  }

  async sync(): Promise<void> {}

  async status(): Promise<Status> {
    return { kind: 'saved' };
  }

  // The rest is for SyncedStore.

  countWaiting(): Promise<number> {
    return this.#alone(async () => {
      const [row] = await this.sql.all<{ count: number }>(`SELECT count(*) AS count FROM changes WHERE seq IS NULL`, []);
      return row?.count ?? 0;
    });
  }

  /** The oldest changes that the server doesn't have yet. Holds whole edits only. */
  waiting(): Promise<Change[]> {
    return this.#alone(async () => {
      // One row too many shows whether the last edit continues after this batch.
      const rows = await this.sql.all<Omit<Change, 'value'> & { value: string }>(
        `SELECT ${COLUMNS} FROM changes WHERE seq IS NULL ORDER BY rowid LIMIT ?`,
        [MOST_AT_ONCE + 1],
      );
      const next = rows[MOST_AT_ONCE];
      const whole = next ? rows.filter((row) => row.editId !== next.editId) : rows;
      return whole.map((row) => ({ ...row, value: JSON.parse(row.value) as unknown }));
    });
  }

  /** Takes changes out of the queue, with the number and the time that the server gave them. */
  async markSent(sent: Change[], accepted: AcceptedChange[]): Promise<void> {
    await this.#transaction(async () => {
      await this.sql.run(
        `UPDATE changes SET seq = row.value ->> 'seq', edited_at = row.value ->> 'editedAt'
         FROM json_each(?) AS row WHERE changes.id = row.value ->> 'id'`,
        [JSON.stringify(accepted)],
      );
      await this.#refresh(sent); // A corrected time can change which value is the newest.
    });
    this.#changed();
  }

  /** The number of the last change that this device has fetched. */
  lastSeq(): Promise<number> {
    return this.#alone(async () => Number((await this.#read('last_seq')) ?? 0));
  }

  /**
   * Saves changes from the server. The number of the last one is saved with them: if this is
   * interrupted, neither is saved and the same changes are fetched again.
   */
  async receive(changes: StoredChange[]): Promise<void> {
    const last = changes.at(-1);
    if (!last) return;
    await this.#transaction(async () => {
      await this.sql.run(
        `${INSERT} ON CONFLICT (id) DO UPDATE SET seq = excluded.seq, edited_at = excluded.edited_at`,
        [JSON.stringify(changes)],
      );
      await this.#refresh(changes);
      await this.#write('last_seq', String(last.seq));
    });
    this.#changed();
  }

  /** Brings the object tables up to date with these changes. */
  async #refresh(changes: Pick<Change, 'entity' | 'entityId'>[]): Promise<void> {
    for (const kind of kinds) {
      const ids = new Set(changes.filter((change) => change.entity === kind).map((change) => change.entityId));
      if (ids.size > 0) await this.sql.run(refresh(kind, 'listed'), [JSON.stringify([...ids])]);
    }
  }

  async #read(name: string): Promise<string | undefined> {
    const [row] = await this.sql.all<{ value: string }>(`SELECT value FROM meta WHERE name = ?`, [name]);
    return row?.value;
  }

  #write(name: string, value: string): Promise<void> {
    const values: SqlValue[] = [name, value];
    return this.sql.run(
      `INSERT INTO meta (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value`,
      values,
    );
  }

  #changed() {
    for (const listener of this.#listeners) listener();
  }

  /** Runs one piece of work at a time, so nothing can slip into the middle of a transaction. */
  #alone<T>(work: () => Promise<T>): Promise<T> {
    const result = this.#last.then(work);
    this.#last = result.catch(() => undefined);
    return result;
  }

  #transaction<T>(work: () => Promise<T>): Promise<T> {
    return this.#alone(async () => {
      await this.sql.exec('BEGIN IMMEDIATE');
      try {
        const result = await work();
        await this.sql.exec('COMMIT');
        return result;
      } catch (error) {
        await this.sql.exec('ROLLBACK').catch(() => undefined);
        throw error;
      }
    });
  }
}

const byteLength = (text: string) => new TextEncoder().encode(text).length;
