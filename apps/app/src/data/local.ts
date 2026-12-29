import type { AcceptedChange, Change, StoredChange } from '@love/api-client';
import {
  changedFields,
  changesBackTo,
  DELETED,
  kinds,
  makeChanges,
  MOST_AT_ONCE,
  uuidv7,
  type Edit,
  type Kind,
  type OlderValue,
  type Stored,
} from '@love/core';

import { MIGRATIONS } from './migrations';
import type { Sql, SqlValue } from './sql';
import type { Status, Store } from './store';
import { NEWEST_FIRST, readFields, rebuild, refresh, TABLES, validChange } from './tables';

/** The account that this device syncs with. */
export interface Account {
  server: string;
  /** The id of the user on that server. */
  id: string;
  email: string;
}

/** What to do when the device and the server both have data. */
export type FirstSync = 'combine' | 'server' | 'device';

/** Saved before the data of a server came in, in case that wasn't what the person wanted. */
export interface SavedBackup {
  savedAt: number;
  changes: Change[];
}

export interface Device {
  now: () => number;
  randomBytes: (count: number) => Uint8Array;
}

/** The columns of a change, in the names that the API uses. */
const COLUMNS = `id, edit_id AS editId, entity, entity_id AS entityId, field, value, edited_at AS editedAt, device_id AS deviceId`;

/** Reads a list of changes from one JSON value. One statement for many rows is much faster in a browser. */
const FROM_JSON = `
  SELECT row.value ->> 'id', row.value ->> 'editId', row.value ->> 'entity', row.value ->> 'entityId',
    row.value ->> 'field', row.value -> 'value', row.value ->> 'editedAt', row.value ->> 'deviceId', row.value ->> 'seq'
  FROM json_each(?) AS row WHERE true`;

const INSERT = `INSERT INTO changes (id, edit_id, entity, entity_id, field, value, edited_at, device_id, seq) ${FROM_JSON}`;

/** Keeps everything on this device. The only code that writes to its database. */
export class LocalStore implements Store {
  #last: Promise<unknown> = Promise.resolve();
  #listeners = new Set<() => void>();
  #deleted = false;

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
         ) WHERE place > 1 AND value <> 'null' ORDER BY ${NEWEST_FIRST}`,
        [kind, id, DELETED],
      );
      return rows.map((row) => ({ ...row, value: JSON.parse(row.value) }) as OlderValue<K>);
    });
  }

  async save(edits: Edit[]): Promise<void> {
    const fields = changedFields(edits);
    if (fields.length === 0) return;
    await this.#transaction(async () => {
      const latest = await this.sql.all<{ place: number; editedAt: number }>(
        `SELECT listed.key AS place, max(edited_at) AS editedAt
         FROM json_each(?) AS listed JOIN changes
           ON entity = listed.value ->> 'entity' AND entity_id = listed.value ->> 'entityId' AND field = listed.value ->> 'field'
         GROUP BY listed.key`,
        [JSON.stringify(fields)],
      );
      const replaced = new Map(latest.map(({ place, editedAt }) => [Number(place), editedAt]));
      const now = this.device.now();
      const changes = makeChanges(
        fields,
        fields.map((_, place) => replaced.get(place)),
        { editId: uuidv7(now, this.device.randomBytes(10)), deviceId: this.deviceId, now, randomBytes: this.device.randomBytes },
      );
      await this.sql.run(INSERT, [JSON.stringify(changes)]);
      await this.#refresh(changes);
    });
    this.#changed();
  }

  async sync(): Promise<void> {}

  async status(): Promise<Status> {
    return { kind: 'saved' };
  }

  /** What this device keeps for itself, and never syncs. */
  remembered<T>(name: string): Promise<T | undefined> {
    return this.#alone(async () => JSON.parse((await this.#read(name)) ?? 'null') ?? undefined);
  }

  remember(name: string, value: unknown): Promise<void> {
    return this.#alone(() => this.#write(name, JSON.stringify(value)));
  }

  // The next part is for backups, and for connecting to a server.

  /** Every change, in the order it was saved. */
  all(): Promise<Change[]> {
    return this.#alone(() => this.#all());
  }

  /**
   * Makes everything as it was in the backup. What happened since then stays in the history, and the
   * way back is saved as new changes, so that it also reaches the other devices.
   */
  async restore(backup: Change[]): Promise<void> {
    await this.#transaction(async () => {
      const rows = JSON.stringify(backup.map((change) => ({ ...change, seq: undefined })));
      await this.sql.run(`${INSERT} ON CONFLICT (id) DO NOTHING`, [rows]);
      await this.#backTo(backup);
    });
    this.#changed();
  }

  /** Whether the person chose where the data should be, or began before there was a choice. */
  async hasStarted(): Promise<boolean> {
    return this.#alone(async () => (await this.#read('started')) !== undefined || (await this.sql.all('SELECT 1 FROM changes LIMIT 1', [])).length > 0);
  }

  setStarted(): Promise<void> {
    return this.#alone(() => this.#write('started', 'yes'));
  }

  account(): Promise<Account | undefined> {
    return this.#alone(async () => JSON.parse((await this.#read('account')) ?? 'null') ?? undefined);
  }

  /** The account whose changes are here. It stays after disconnecting, so that connecting again asks nothing. */
  lastAccount(): Promise<Account | undefined> {
    return this.#alone(async () => JSON.parse((await this.#read('last_account')) ?? 'null') ?? undefined);
  }

  savedBackup(): Promise<SavedBackup | undefined> {
    return this.#alone(async () => JSON.parse((await this.#read('saved_backup')) ?? 'null') ?? undefined);
  }

  /**
   * Connects to an account. Without `first` it is the one that this device synced with before, and
   * syncing goes on. Otherwise `first.changes` is everything that the server has.
   */
  async connect(account: Account, first?: { how: FirstSync; changes: StoredChange[] }): Promise<void> {
    await this.#transaction(async () => {
      if (first) {
        const mine = await this.#all();
        if (mine.length > 0) await this.#write('saved_backup', JSON.stringify({ savedAt: this.device.now(), changes: mine } satisfies SavedBackup));
        if (first.how === 'server') await this.sql.exec('DELETE FROM changes');
        // The numbers are from another server, so for this one everything is new.
        else await this.sql.exec('UPDATE changes SET seq = NULL');
        await this.sql.run(`${INSERT} ON CONFLICT (id) DO UPDATE SET seq = excluded.seq, edited_at = excluded.edited_at`, [JSON.stringify(first.changes)]);
        await this.#write('last_seq', String(first.changes.at(-1)?.seq ?? 0));
        if (first.how === 'device') await this.#backTo(mine);
        else await this.#refreshAll();
      }
      await this.#write('account', JSON.stringify(account));
      await this.#write('last_account', JSON.stringify(account));
      await this.#write('started', 'yes');
    });
    this.#changed();
  }

  /** Everything stays here and on the server. */
  disconnect(): Promise<void> {
    return this.#alone(() => this.sql.run(`DELETE FROM meta WHERE name = 'account'`, []));
  }

  /**
   * Deletes everything on this device, and returns the empty store that takes over. This one can't
   * read or save any more, so what is still running, such as a sync, brings nothing back.
   */
  async deleteEverything(): Promise<LocalStore> {
    await this.#alone(async () => {
      await this.#inTransaction(async () => {
        for (const name of ['changes', ...kinds]) await this.sql.exec(`DELETE FROM ${name}`);
        await this.sql.exec(`DELETE FROM meta WHERE name <> 'tables'`);
      });
      this.#deleted = true;
      // SQLite leaves deleted rows in the file until something is written over them. This writes the file again.
      await this.sql.exec('VACUUM').catch((error) => console.error('The empty database is still large', error));
    });
    return LocalStore.open(this.sql, this.device);
  }

  async #backTo(backup: Change[]): Promise<void> {
    const { now, randomBytes } = this.device;
    const edits = changesBackTo(backup, await this.#all(), { deviceId: this.deviceId, now: now(), randomBytes });
    await this.sql.run(INSERT, [JSON.stringify(edits.flat())]);
    await this.#refreshAll();
  }

  async #refreshAll(): Promise<void> {
    for (const kind of kinds) {
      await this.sql.exec(`DELETE FROM ${kind}`);
      await this.sql.exec(refresh(kind, 'all'));
    }
  }

  async #all(): Promise<Change[]> {
    const rows = await this.sql.all<Omit<Change, 'value'> & { value: string }>(`SELECT ${COLUMNS} FROM changes ORDER BY rowid`, []);
    return rows.map((row) => ({ ...row, value: JSON.parse(row.value) as unknown }));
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
    const result = this.#last.then(() => {
      if (this.#deleted) throw new Error('This data was deleted.');
      return work();
    });
    this.#last = result.catch(() => undefined);
    return result;
  }

  #transaction<T>(work: () => Promise<T>): Promise<T> {
    return this.#alone(() => this.#inTransaction(work));
  }

  async #inTransaction<T>(work: () => Promise<T>): Promise<T> {
    await this.sql.exec('BEGIN IMMEDIATE');
    try {
      const result = await work();
      await this.sql.exec('COMMIT');
      return result;
    } catch (error) {
      await this.sql.exec('ROLLBACK').catch(() => undefined);
      throw error;
    }
  }
}
