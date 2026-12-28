import type { Api } from '@love/api-client';
import { isNewer, nextEditedAt, uuidv7, type Change } from '@love/core';

import type { Sql, SqlValue } from './sql';

/** What the status line shows. */
export type Status =
  /** Everything is on this device, and there is no server, or it can't be reached. */
  | { kind: 'saved' }
  | { kind: 'waiting'; count: number }
  | { kind: 'synced' }
  /** The server answered, but not with success. */
  | { kind: 'failed'; message: string };

export interface Snapshot {
  changes: Change[];
  status: Status;
}

export interface Edit {
  /** Chosen by the caller. Saving again with the same key does nothing, so a save can be repeated. */
  key: string;
  entity: string;
  entityId: string;
  /** Only the fields that the user changed. */
  fields: Record<string, unknown>;
}

export interface StoreOptions {
  /** Missing when the app is used only on this device. */
  api?: Api;
  now: () => number;
  randomBytes: (count: number) => Uint8Array;
}

/** What screens can do. In a browser, a tab may be asking another tab to do it. */
export interface StoreApi {
  load(): Promise<Snapshot>;
  save(edit: Edit): Promise<void>;
  sync(): Promise<void>;
}

/**
 * A change without a seq is waiting to be sent, so this one table is both the data and the queue,
 * and one insert saves to both. seq is given by the server.
 */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS changes (
  id        TEXT PRIMARY KEY NOT NULL,
  key       TEXT UNIQUE,
  entity    TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  field     TEXT NOT NULL,
  value     TEXT NOT NULL,
  edited_at INTEGER NOT NULL,
  device_id TEXT NOT NULL,
  seq       INTEGER
);
CREATE INDEX IF NOT EXISTS changes_field ON changes (entity, entity_id, field);
CREATE INDEX IF NOT EXISTS changes_waiting ON changes (id) WHERE seq IS NULL;
CREATE TABLE IF NOT EXISTS meta (name TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
`;

const SEND_AT_ONCE = 200;
const ANSWER_WITHIN_MS = 15_000;

interface Row {
  id: string;
  entity: string;
  entity_id: string;
  field: string;
  value: string;
  edited_at: number;
  device_id: string;
}

const COLUMNS = 'id, entity, entity_id, field, value, edited_at, device_id';

const toChange = (row: Row): Change => ({
  id: row.id,
  entity: row.entity,
  entityId: row.entity_id,
  field: row.field,
  value: JSON.parse(row.value),
  editedAt: row.edited_at,
  deviceId: row.device_id,
});

const toValues = (change: Change): SqlValue[] => [
  change.id,
  change.entity,
  change.entityId,
  change.field,
  JSON.stringify(change.value),
  change.editedAt,
  change.deviceId,
];

/** The only place that writes to the database on this device, online or offline. */
export class Store implements StoreApi {
  #last: Promise<unknown> = Promise.resolve();
  #syncing: Promise<void> | undefined;
  #again = false;
  #outcome: 'none' | 'ok' | 'unreachable' | { message: string } = 'none';
  #listeners = new Set<() => void>();

  private constructor(
    private readonly sql: Sql,
    private readonly options: StoreOptions,
    private readonly deviceId: string,
  ) {}

  static async open(sql: Sql, options: StoreOptions): Promise<Store> {
    await sql.exec(SCHEMA);
    const fresh = uuidv7(options.now(), options.randomBytes(10));
    await sql.run(`INSERT INTO meta (name, value) VALUES ('device_id', ?) ON CONFLICT (name) DO NOTHING`, [fresh]);
    const [device] = await sql.all<{ value: string }>(`SELECT value FROM meta WHERE name = ?`, ['device_id']);
    return new Store(sql, options, device?.value ?? fresh);
  }

  /** Calls the listener after the data or the status has changed. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  load(): Promise<Snapshot> {
    return this.#alone(async () => {
      const rows = await this.sql.all<Row>(`SELECT ${COLUMNS} FROM changes`, []);
      const [waiting] = await this.sql.all<{ count: number }>(
        `SELECT count(*) AS count FROM changes WHERE seq IS NULL`,
        [],
      );
      return { changes: rows.map(toChange), status: this.#status(waiting?.count ?? 0) };
    });
  }

  async save({ key, entity, entityId, fields }: Edit): Promise<void> {
    await this.#transaction(async () => {
      for (const [field, value] of Object.entries(fields)) {
        const rows = await this.sql.all<Row>(
          `SELECT ${COLUMNS} FROM changes WHERE entity = ? AND entity_id = ? AND field = ?`,
          [entity, entityId, field],
        );
        const current = rows.map(toChange).reduce<Change | undefined>((a, b) => (a && isNewer(a, b) ? a : b), undefined);
        const editedAt = nextEditedAt(this.options.now(), current);
        // The id is made from the same time as the edit. If the server brings two edits back to the
        // same moment, because this clock was ahead, the ids still put them in the right order.
        const id = uuidv7(editedAt, this.options.randomBytes(10));
        await this.sql.run(
          `INSERT INTO changes (${COLUMNS}, key) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (key) DO NOTHING`,
          [...toValues({ id, entity, entityId, field, value, editedAt, deviceId: this.deviceId }), `${key}:${field}`],
        );
      }
    });
    this.#changed();
    void this.sync();
  }

  /** Sends what is waiting, then fetches what is new. Never throws: the result is in the status. */
  sync(): Promise<void> {
    if (!this.options.api) return Promise.resolve();
    if (this.#syncing) {
      // Something may have been saved after the running sync read the queue.
      this.#again = true;
      return this.#syncing;
    }
    this.#syncing = (async () => {
      do {
        this.#again = false;
        await this.#syncOnce(this.options.api!);
      } while (this.#again && this.#outcome === 'ok');
      this.#syncing = undefined;
    })();
    return this.#syncing;
  }

  async #syncOnce(api: Api): Promise<void> {
    const before = JSON.stringify(this.#outcome);
    let received = false;
    try {
      while (await this.#send(api)) received = true;
      for (let more = true; more; ) {
        const page = await this.#fetch(api);
        more = page.hasMore;
        received ||= page.count > 0;
      }
      this.#outcome = 'ok';
    } catch (error) {
      if (error instanceof ServerError) this.#outcome = { message: error.message };
      else if (isNetworkError(error)) this.#outcome = 'unreachable';
      else {
        // Such as a page of a public Wi-Fi sign-in instead of JSON, or the database refusing a write.
        console.error('Sync stopped', error);
        this.#outcome = { message: 'The answer could not be read or saved' };
      }
    }
    if (received || JSON.stringify(this.#outcome) !== before) this.#changed();
  }

  /** Sends one batch. Returns false when nothing was waiting. */
  async #send(api: Api): Promise<boolean> {
    const rows = await this.#alone(() =>
      this.sql.all<Row>(`SELECT ${COLUMNS} FROM changes WHERE seq IS NULL ORDER BY id LIMIT ?`, [SEND_AT_ONCE]),
    );
    if (rows.length === 0) return false;
    const result = await api.POST('/api/v1/changes', {
      body: { changes: rows.map(toChange) },
      signal: timeout(),
    });
    const { changes } = answer(result);
    if (changes.length !== rows.length) throw new ServerError('The server did not answer for every change');
    await this.#transaction(async () => {
      for (const { id, seq, editedAt } of changes) {
        await this.sql.run(`UPDATE changes SET seq = ?, edited_at = ? WHERE id = ?`, [seq, editedAt, id]);
      }
    });
    return true;
  }

  async #fetch(api: Api): Promise<{ hasMore: boolean; count: number }> {
    const [seen] = await this.#alone(() =>
      this.sql.all<{ value: string }>(`SELECT value FROM meta WHERE name = ?`, ['last_seq']),
    );
    const result = await api.GET('/api/v1/changes', {
      params: { query: { after: Number(seen?.value ?? 0) } },
      signal: timeout(),
    });
    const { changes, hasMore } = answer(result);
    const last = changes.at(-1);
    if (!last) return { hasMore: false, count: 0 };
    // The changes and the number of the last one are saved together. If this is interrupted,
    // neither is saved and the same changes are fetched again.
    await this.#transaction(async () => {
      for (const { seq, ...change } of changes) {
        await this.sql.run(
          `INSERT INTO changes (${COLUMNS}, seq) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (id) DO UPDATE SET seq = excluded.seq, edited_at = excluded.edited_at`,
          [...toValues(change), seq],
        );
      }
      await this.sql.run(
        `INSERT INTO meta (name, value) VALUES ('last_seq', ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value`,
        [String(last.seq)],
      );
    });
    return { hasMore, count: changes.length };
  }

  #status(waiting: number): Status {
    if (typeof this.#outcome === 'object') return { kind: 'failed', message: this.#outcome.message };
    if (!this.options.api) return { kind: 'saved' };
    if (waiting > 0) return { kind: 'waiting', count: waiting };
    return { kind: this.#outcome === 'ok' ? 'synced' : 'saved' };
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

class ServerError extends Error {}

function answer<T>({ data, error, response }: { data?: T; error?: unknown; response: Response }): T {
  if (data !== undefined) return data;
  const message = (error as { message?: unknown } | undefined)?.message;
  throw new ServerError(typeof message === 'string' ? message : `The server answered with an error (${response.status})`);
}

/** fetch reports a lost connection as a TypeError, and a timeout as an AbortError. */
function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError || (error as Error | undefined)?.name === 'AbortError';
}

/** React Native has no AbortSignal.timeout. */
function timeout(): AbortSignal {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ANSWER_WITHIN_MS);
  // Lets Node stop while this is running. Browsers and phones return a number here.
  (timer as { unref?: () => void }).unref?.();
  return controller.signal;
}
