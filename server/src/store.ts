import type { AcceptedChange, StoredChange } from '@love/api-client';
import type { SavedConnection, SavedReturn } from '@love/connections';
import {
  applyChange,
  changedFields,
  changesBackTo,
  DELETED,
  isKind,
  KINDS,
  makeChanges,
  olderValues,
  uuidv7,
  type Change,
  type Current,
  type Edit,
  type Kind,
  type OlderValue,
} from '@love/core';
import pg from 'pg';

import { MIGRATIONS } from './migrations';

// pg returns bigint as text, because it can be larger than a JavaScript number. Ours are times and
// counters, which stay far below that.
pg.types.setTypeParser(pg.types.builtins.INT8, Number);

/** Any fixed numbers. Two servers that start together wait for each other on the first one, and two new accounts on the other. */
const MIGRATING = 5683;
const ADDING_ACCOUNT = 5684;

interface ObjectRow {
  kind: Kind;
  id: string;
  data: Record<string, unknown>;
  versions: Current['versions'];
}

export interface Clock {
  now: () => number;
  randomBytes: (count: number) => Uint8Array;
}

/**
 * All SQL is in this file. Every method for data takes the user, and every query must filter by it,
 * because all users share the same tables. Only the few for the admin don't.
 */
export class Store {
  private constructor(
    private readonly pool: pg.Pool,
    private readonly clock: Clock,
  ) {}

  static async open(url: string, clock: Clock): Promise<Store> {
    const pool = new pg.Pool({ connectionString: url });
    // A connection that breaks while nobody uses it is replaced by the pool. Without a listener,
    // Node would stop the whole program.
    pool.on('error', (error) => console.warn('Lost a connection to Postgres:', error.message));
    const store = new Store(pool, clock);
    try {
      await store.#migrate();
    } catch (error) {
      await pool.end();
      throw error;
    }
    return store;
  }

  close(): Promise<void> {
    return this.pool.end();
  }

  /** Whether anyone has an account here. */
  async hasAccounts(): Promise<boolean> {
    const { rowCount } = await this.pool.query('SELECT 1 FROM users WHERE email IS NOT NULL LIMIT 1');
    return rowCount !== 0;
  }

  /**
   * Adds an account and returns its user, or says why not. The first one is the admin, and takes over
   * what was saved before there were accounts. `onlyFirst` refuses everyone after it. An invite is used up.
   */
  addAccount({ email, password, onlyFirst, invite }: { email: string; password: string; onlyFirst: boolean; invite?: string }): Promise<{ id: string } | 'closed' | 'taken' | 'badInvite'> {
    return this.#transaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock($1)', [ADDING_ACCOUNT]);
      if (invite !== undefined) {
        const { rows } = await client.query('SELECT 1 FROM invites WHERE code = $1 AND NOT removed AND works_until > $2 AND (email IS NULL OR email = $3)', [invite, this.clock.now(), email]);
        if (!rows[0]) return 'badInvite';
      }
      const { rows } = await client.query<{ email: string | null; id: string }>(
        'SELECT id, email FROM users WHERE email IS NULL OR email = $1 OR id = (SELECT id FROM users WHERE email IS NOT NULL LIMIT 1)',
        [email],
      );
      const first = rows.every((row) => row.email === null);
      if (!first && onlyFirst) return 'closed';
      if (rows.some((row) => row.email === email)) return 'taken';
      const before = first ? rows[0] : undefined;
      const id = before?.id ?? uuidv7(this.clock.now(), this.clock.randomBytes(10));
      await client.query(
        `INSERT INTO users (id, email, password, admin) VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO UPDATE SET email = excluded.email, password = excluded.password, admin = excluded.admin`,
        [id, email, password, first],
      );
      // Another invite for the same email can't be used any more either.
      await client.query('DELETE FROM invites WHERE code = $1 OR email = $2', [invite ?? null, email]);
      return { id };
    });
  }

  async findAccount(email: string): Promise<{ id: string; password: string } | undefined> {
    const { rows } = await this.pool.query('SELECT id, password FROM users WHERE email = $1', [email]);
    return rows[0];
  }

  /** Changes the password and signs out everywhere, except in the session `keep`. Returns whether there is such an account. */
  setPassword(userId: string, password: string, keep?: Buffer): Promise<boolean> {
    return this.#transaction(async (client) => {
      const { rowCount } = await client.query('UPDATE users SET password = $2 WHERE id = $1 AND email IS NOT NULL', [userId, password]);
      if (!rowCount) return false;
      await client.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash IS DISTINCT FROM $2', [userId, keep ?? null]);
      return true;
    });
  }

  // The next ones are about everyone on the server, and only for the admin. They never read anyone's data.

  /** The admin first. */
  async users(): Promise<{ id: string; email: string; admin: boolean; usedAt: number | null }[]> {
    const { rows } = await this.pool.query('SELECT id, email, admin, used_at AS "usedAt" FROM users WHERE email IS NOT NULL ORDER BY admin DESC, email');
    return rows;
  }

  /** Deletes the account with all its data. Never the admin's. Returns whether it was there. */
  deleteUser(userId: string): Promise<boolean> {
    return this.#transaction(async (client) => {
      // Waits for a save of this person that is running.
      const { rows } = await client.query('SELECT 1 FROM users WHERE id = $1 AND NOT admin AND email IS NOT NULL FOR UPDATE', [userId]);
      if (!rows[0]) return false;
      for (const table of ['changes', 'objects']) await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [userId]);
      // Everything else goes with it.
      await client.query('DELETE FROM users WHERE id = $1', [userId]);
      return true;
    });
  }

  /** Those that still work, the oldest first. */
  async invites(): Promise<{ code: string; email: string | null; worksUntil: number }[]> {
    const { rows } = await this.pool.query('SELECT code, email, works_until AS "worksUntil" FROM invites WHERE NOT removed AND works_until > $1 ORDER BY works_until', [this.clock.now()]);
    return rows;
  }

  async findInvite(code: string): Promise<{ email: string | null } | undefined> {
    const { rows } = await this.pool.query('SELECT email FROM invites WHERE code = $1 AND NOT removed AND works_until > $2', [code, this.clock.now()]);
    return rows[0];
  }

  async addInvite(code: string, email: string | undefined, worksUntil: number): Promise<void> {
    await this.pool.query('DELETE FROM invites WHERE works_until <= $1', [this.clock.now()]);
    await this.pool.query('INSERT INTO invites (code, email, works_until) VALUES ($1, $2, $3)', [code, email ?? null, worksUntil]);
  }

  /** Removes it, or brings it back. Returns whether it is there. */
  async setInviteRemoved(code: string, removed: boolean): Promise<boolean> {
    const { rowCount } = await this.pool.query('UPDATE invites SET removed = $2 WHERE code = $1 AND works_until > $3', [code, removed, this.clock.now()]);
    return rowCount !== 0;
  }

  /**
   * Deletes everything of this person and signs them out everywhere. The account stays, with a new id:
   * a device that has the old one then sees that nothing of its copy is here. `seq` is the last change
   * that the person's device has. If there are newer ones, this deletes nothing and returns false.
   */
  deleteData(userId: string, seq?: number): Promise<boolean> {
    return this.#write(userId, async (client, lastSeq) => {
      if (seq !== undefined && seq !== lastSeq) return false;
      const id = uuidv7(this.clock.now(), this.clock.randomBytes(10));
      await client.query('INSERT INTO users (id) VALUES ($1)', [id]);
      // The limit of a service for this month goes on.
      await client.query('UPDATE service_requests SET user_id = $2 WHERE user_id = $1', [userId, id]);
      for (const table of ['changes', 'objects']) await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [userId]);
      // The sessions and the connections go with it.
      const { rows } = await client.query('DELETE FROM users WHERE id = $1 RETURNING email, password, admin, used_at', [userId]);
      await client.query('UPDATE users SET email = $2, password = $3, admin = $4, used_at = $5 WHERE id = $1', [id, rows[0].email, rows[0].password, rows[0].admin, rows[0].used_at]);
      return true;
    });
  }

  async addSession(userId: string, tokenHash: Buffer): Promise<void> {
    const now = this.clock.now();
    await this.pool.query('INSERT INTO sessions (token_hash, user_id, used_at) VALUES ($1, $2, $3)', [tokenHash, userId, now]);
    await this.pool.query('UPDATE users SET used_at = $2 WHERE id = $1', [userId, now]);
  }

  /** Whose session it is, if it was used after `since`. */
  async findSession(tokenHash: Buffer, since: number): Promise<{ userId: string; email: string; admin: boolean; usedAt: number } | undefined> {
    const { rows } = await this.pool.query(
      `SELECT user_id AS "userId", email, admin, sessions.used_at AS "usedAt" FROM sessions JOIN users ON users.id = user_id
       WHERE token_hash = $1 AND sessions.used_at > $2`,
      [tokenHash, since],
    );
    return rows[0];
  }

  /** Notes that the session was used now, and removes the ones nobody used since `since`. */
  async keepSession(tokenHash: Buffer, since: number): Promise<void> {
    await this.pool.query(
      'WITH session AS (UPDATE sessions SET used_at = $2 WHERE token_hash = $1 RETURNING user_id) UPDATE users SET used_at = $2 WHERE id IN (SELECT user_id FROM session)',
      [tokenHash, this.clock.now()],
    );
    await this.pool.query('DELETE FROM sessions WHERE used_at <= $1', [since]);
  }

  async removeSession(tokenHash: Buffer): Promise<void> {
    await this.pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
  }

  /** The number of the last change of this user. */
  async lastSeq(userId: string): Promise<number> {
    const { rows } = await this.pool.query('SELECT last_seq FROM users WHERE id = $1', [userId]);
    return rows[0]?.last_seq ?? 0;
  }

  /**
   * Saves changes from a device, all or none. A change that is already saved is not saved again,
   * and gets the same answer as the first time.
   */
  append(userId: string, changes: Change[]): Promise<AcceptedChange[]> {
    return this.#write(userId, async (client, lastSeq) => {
      const { rows } = await client.query<AcceptedChange>(
        `SELECT id, seq, edited_at AS "editedAt" FROM changes WHERE user_id = $1 AND id = ANY($2::uuid[])`,
        [userId, changes.map((change) => change.id)],
      );
      const accepted = new Map(rows.map((row) => [row.id, row]));
      const now = this.clock.now();
      const added: StoredChange[] = [];
      for (const change of changes) {
        if (accepted.has(change.id)) continue;
        // A time in the future means that the device's clock is wrong. It must not win forever.
        const stored = { ...change, seq: lastSeq + added.length + 1, editedAt: Math.min(change.editedAt, now) };
        added.push(stored);
        accepted.set(change.id, { id: stored.id, seq: stored.seq, editedAt: stored.editedAt });
      }
      await this.#insert(client, userId, added, now);
      return changes.map((change) => accepted.get(change.id)!);
    });
  }

  /**
   * Up to limit changes with a seq above the given one, in order, and whether there are more.
   * It leaves out the start of an edit that doesn't fit, so that no device ever has a part of one.
   */
  async after(userId: string, seq: number, limit: number): Promise<{ changes: StoredChange[]; hasMore: boolean }> {
    const { rows } = await this.pool.query<StoredChange>(
      `SELECT ${COLUMNS} FROM changes WHERE user_id = $1 AND seq > $2 ORDER BY seq LIMIT $3`,
      [userId, seq, limit + 1],
    );
    const next = rows[limit];
    if (!next) return { changes: rows, hasMore: false };
    const whole = rows.filter((row) => row.editId !== next.editId);
    // One edit fills more than a page. The app never makes one, but an empty page would mean that
    // the device could never fetch what comes after it.
    return { changes: whole.length > 0 ? whole : rows.slice(0, limit), hasMore: true };
  }

  async list(userId: string, kind: Kind, deleted: boolean): Promise<{ id: string; fields: Record<string, unknown> }[]> {
    const { rows } = await this.pool.query(
      'SELECT id, data AS fields FROM objects WHERE user_id = $1 AND kind = $2 AND deleted = $3 ORDER BY id',
      [userId, kind, deleted],
    );
    // A value that was taken away is null here, and missing for the app.
    return rows.map(({ id, fields }) => ({ id, fields: Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null)) }));
  }

  async history<K extends Kind>(userId: string, kind: K, id: string): Promise<OlderValue<K>[]> {
    const { rows } = await this.pool.query<StoredChange>(
      `SELECT ${COLUMNS} FROM changes WHERE user_id = $1 AND entity = $2 AND entity_id = $3`,
      [userId, kind, id],
    );
    return olderValues(kind, rows);
  }

  /** Saves edits made in the browser, all or none. Does nothing if this editId is already saved. */
  save(userId: string, editId: string, edits: Edit[]): Promise<void> {
    return this.#write(userId, async (client, lastSeq) => {
      const saved = await client.query('SELECT 1 FROM changes WHERE user_id = $1 AND edit_id = $2 LIMIT 1', [userId, editId]);
      if (saved.rowCount) return;
      const fields = changedFields(edits);
      const objects = await this.#objects(client, userId, fields);
      const now = this.clock.now();
      const changes = makeChanges(
        fields,
        fields.map(({ entity, entityId, field }) => objects.get(key(entity, entityId))?.versions[field]?.editedAt),
        { editId, deviceId: 'browser', now, randomBytes: this.clock.randomBytes },
      );
      await this.#insert(client, userId, changes.map((change, i) => ({ ...change, seq: lastSeq + i + 1 })), now);
    });
  }

  /**
   * Makes everything as it was in the backup, which can be from another account or server. The way
   * back is saved as new changes, so it also reaches the devices.
   */
  restore(userId: string, backup: Change[]): Promise<void> {
    return this.#write(userId, async (client, lastSeq) => {
      const now = this.clock.now();
      const add = async (changes: Change[]) => {
        await this.#insert(client, userId, changes.map((change, i) => ({ ...change, editedAt: Math.min(change.editedAt, now), seq: lastSeq + i + 1 })), now);
        lastSeq += changes.length;
      };
      const all = async () => (await client.query<Change>(`SELECT ${COLUMNS} FROM changes WHERE user_id = $1 ORDER BY seq`, [userId])).rows;
      const known = new Set((await all()).map(({ id }) => id));
      const missing = new Map(backup.filter(({ id }) => !known.has(id)).map((change) => [change.id, change]));
      await add([...missing.values()]);
      for (const edit of changesBackTo(backup, await all(), { deviceId: 'browser', now, randomBytes: this.clock.randomBytes })) await add(edit);
    });
  }

  /** The outside services that this person connected, without their keys. */
  async connections(userId: string): Promise<(SavedConnection & { service: string })[]> {
    const { rows } = await this.pool.query(
      'SELECT service, saved, refreshed_at AS "refreshedAt", last_requests AS "lastRequests" FROM connections WHERE user_id = $1 ORDER BY service',
      [userId],
    );
    return rows;
  }

  /** Still encrypted. */
  async connectionKeys(userId: string, service: string): Promise<Buffer | undefined> {
    const { rows } = await this.pool.query('SELECT keys FROM connections WHERE user_id = $1 AND service = $2', [userId, service]);
    return rows[0]?.keys;
  }

  /** Without `keys` it changes a connection that is there, and never brings back one that isn't. */
  async keepConnection(userId: string, service: string, { saved, refreshedAt, lastRequests }: SavedConnection, keys?: Buffer): Promise<void> {
    const values = [userId, service, JSON.stringify(saved), refreshedAt, lastRequests];
    if (!keys) {
      await this.pool.query('UPDATE connections SET saved = $3, refreshed_at = $4, last_requests = $5 WHERE user_id = $1 AND service = $2', values);
      return;
    }
    await this.pool.query(
      `INSERT INTO connections (user_id, service, saved, refreshed_at, last_requests, keys) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id, service) DO UPDATE
         SET saved = excluded.saved, refreshed_at = excluded.refreshed_at, last_requests = excluded.last_requests, keys = excluded.keys`,
      [...values, keys],
    );
  }

  async removeConnection(userId: string, service: string): Promise<void> {
    await this.pool.query('DELETE FROM connections WHERE user_id = $1 AND service = $2', [userId, service]);
  }

  async instrumentReturns(userId: string): Promise<SavedReturn[]> {
    const { rows } = await this.pool.query('SELECT saved FROM instrument_returns WHERE user_id = $1', [userId]);
    return rows[0]?.saved ?? [];
  }

  async keepInstrumentReturns(userId: string, returns: SavedReturn[]): Promise<void> {
    await this.pool.query('INSERT INTO instrument_returns (user_id, saved) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET saved = excluded.saved', [userId, JSON.stringify(returns)]);
  }

  async countRequest(userId: string, service: string, month: string): Promise<void> {
    await this.pool.query(
      `INSERT INTO service_requests (user_id, service, month, count) VALUES ($1, $2, $3, 1)
       ON CONFLICT (user_id, service, month) DO UPDATE SET count = service_requests.count + 1`,
      [userId, service, month],
    );
  }

  async countedRequests(userId: string, service: string, month: string): Promise<number> {
    const { rows } = await this.pool.query('SELECT count FROM service_requests WHERE user_id = $1 AND service = $2 AND month = $3', [userId, service, month]);
    return rows[0]?.count ?? 0;
  }

  /** Saves the changes and brings their objects up to date. */
  async #insert(client: pg.PoolClient, userId: string, changes: StoredChange[], now: number): Promise<void> {
    const last = changes.at(-1);
    if (!last) return;
    const column = (name: keyof StoredChange) => changes.map((change) => change[name]);
    // One array for each column, so that 500 changes are still one statement.
    await client.query(
      `INSERT INTO changes (user_id, received_at, seq, id, edit_id, entity, entity_id, field, value, edited_at, device_id)
       SELECT $1, $2, * FROM unnest($3::bigint[], $4::uuid[], $5::text[], $6::text[], $7::uuid[], $8::text[], $9::json[], $10::bigint[], $11::text[])`,
      [
        userId,
        now,
        column('seq'),
        column('id'),
        column('editId'),
        column('entity'),
        column('entityId'),
        column('field'),
        changes.map((change) => JSON.stringify(change.value)),
        column('editedAt'),
        column('deviceId'),
      ],
    );
    await client.query('UPDATE users SET last_seq = $2 WHERE id = $1', [userId, last.seq]);
    await this.#apply(client, userId, changes);
  }

  async #apply(client: pg.PoolClient, userId: string, changes: Change[]): Promise<void> {
    const objects = await this.#objects(client, userId, changes);
    const touched = new Map<string, ObjectRow>();
    for (const change of changes) {
      // A kind that this version doesn't know yet. Its objects are made after the update.
      if (!isKind(change.entity)) continue;
      const name = key(change.entity, change.entityId);
      const before = objects.get(name) ?? { kind: change.entity, id: change.entityId, data: {}, versions: {} };
      const { values, versions } = applyChange(change.entity, { values: before.data, versions: before.versions }, change);
      if (versions === before.versions) continue;
      const after = { ...before, data: values, versions };
      objects.set(name, after);
      touched.set(name, after);
    }
    const rows = [...touched.values()];
    if (rows.length === 0) return;
    await client.query(
      `INSERT INTO objects (user_id, kind, id, deleted, data, versions)
       SELECT $1, * FROM unnest($2::text[], $3::uuid[], $4::boolean[], $5::jsonb[], $6::jsonb[])
       ON CONFLICT (user_id, kind, id) DO UPDATE
         SET deleted = excluded.deleted, data = excluded.data, versions = excluded.versions`,
      [
        userId,
        rows.map((row) => row.kind),
        rows.map((row) => row.id),
        rows.map((row) => row.data[DELETED] === true),
        // deleted has its own column, so that data holds only what the user entered.
        rows.map(({ data: { [DELETED]: _, ...data } }) => JSON.stringify(data)),
        rows.map((row) => JSON.stringify(row.versions)),
      ],
    );
  }

  /** The objects that these changes belong to. */
  async #objects(
    client: pg.PoolClient,
    userId: string,
    changes: Pick<Change, 'entity' | 'entityId'>[],
  ): Promise<Map<string, ObjectRow>> {
    const wanted = new Map(changes.map((change) => [key(change.entity, change.entityId), change]));
    const { rows } = await client.query<ObjectRow & { deleted: boolean }>(
      `SELECT kind, id, deleted, data, versions
       FROM unnest($2::text[], $3::uuid[]) AS wanted (kind, id) JOIN objects USING (kind, id)
       WHERE user_id = $1`,
      [userId, [...wanted.values()].map((change) => change.entity), [...wanted.values()].map((change) => change.entityId)],
    );
    return new Map(
      rows.map(({ kind, id, deleted, data, versions }) => [
        key(kind, id),
        { kind, id, data: { ...data, [DELETED]: deleted }, versions },
      ]),
    );
  }

  /**
   * Runs work in a transaction, one at a time for each user. This keeps seq in order: a change can't
   * become visible after a higher number, which a device that is fetching would then never see.
   */
  #write<T>(userId: string, work: (client: pg.PoolClient, lastSeq: number) => Promise<T>): Promise<T> {
    return this.#transaction(async (client) => {
      const { rows } = await client.query('SELECT last_seq FROM users WHERE id = $1 FOR UPDATE', [userId]);
      if (!rows[0]) throw new Error('There is no such user');
      return work(client, rows[0].last_seq);
    });
  }

  async #transaction<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      client.release();
      return result;
    } catch (error) {
      // If even this fails, the connection is broken. Passing the error to release throws it away.
      const broken = await client.query('ROLLBACK').then(() => undefined, (reason: Error) => reason);
      client.release(broken);
      throw error;
    }
  }

  #migrate(): Promise<void> {
    return this.#transaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATING]);
      await client.query('CREATE TABLE IF NOT EXISTS meta (name text PRIMARY KEY, value text NOT NULL)');
      const { rows } = await client.query<{ name: string; value: string }>('SELECT name, value FROM meta');
      const meta = new Map(rows.map((row) => [row.name, row.value]));
      const write = (name: string, value: string) =>
        client.query('INSERT INTO meta VALUES ($1, $2) ON CONFLICT (name) DO UPDATE SET value = excluded.value', [name, value]);

      const done = Number(meta.get('version') ?? 0);
      if (done > MIGRATIONS.length) {
        throw new Error('The database is from a newer version of the server. Update the server.');
      }
      for (const step of MIGRATIONS.slice(done)) await client.query(step);
      await write('version', String(MIGRATIONS.length));

      // The objects hold only the fields that this version knows, so a new field means making them again.
      const kinds = JSON.stringify(KINDS);
      if (meta.get('kinds') !== kinds) {
        await this.#rebuild(client);
        await write('kinds', kinds);
      }
    });
  }

  async #rebuild(client: pg.PoolClient): Promise<void> {
    await client.query('DELETE FROM objects');
    const users = await client.query<{ id: string }>('SELECT id FROM users');
    for (const { id } of users.rows) {
      let changes: StoredChange[];
      let seq = 0;
      do {
        ({ rows: changes } = await client.query<StoredChange>(
          `SELECT ${COLUMNS} FROM changes WHERE user_id = $1 AND seq > $2 ORDER BY seq LIMIT 5000`,
          [id, seq],
        ));
        await this.#apply(client, id, changes);
        seq = changes.at(-1)?.seq ?? seq;
      } while (changes.length > 0);
    }
  }
}

/** The columns of a change, in the names that the API uses. */
const COLUMNS = `seq, id, edit_id AS "editId", entity, entity_id AS "entityId", field, value, edited_at AS "editedAt", device_id AS "deviceId"`;

const key = (kind: string, id: string) => `${kind} ${id}`;
