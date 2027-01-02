/**
 * The steps that bring an older database up to date, in order. Each one runs once.
 * Never change a step that people may already have run. Add a new one.
 *
 * Only the changes need this. The object tables are built from them, see tables.ts.
 */
export const MIGRATIONS = [
  // 1. The sync test.
  `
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
  CREATE TABLE IF NOT EXISTS meta (name TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
  `,

  // 2. Changes that were saved together have the same edit_id. It replaces key, which was
  // "<edit>:<field>" for changes made here, and empty for changes from other devices.
  //
  // A change without a seq is waiting to be sent, so this one table is both the data and the queue,
  // and one insert saves to both. The server gives out seq.
  `
  CREATE TABLE changes_new (
    id        TEXT PRIMARY KEY NOT NULL,
    edit_id   TEXT NOT NULL,
    entity    TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    field     TEXT NOT NULL,
    value     TEXT NOT NULL,
    edited_at INTEGER NOT NULL,
    device_id TEXT NOT NULL,
    seq       INTEGER
  );
  INSERT INTO changes_new
    SELECT id, coalesce(substr(key, 1, instr(key, ':') - 1), id), entity, entity_id, field, value, edited_at, device_id, seq
    FROM changes ORDER BY rowid;
  DROP TABLE changes;
  ALTER TABLE changes_new RENAME TO changes;
  CREATE INDEX changes_field ON changes (entity, entity_id, field, edited_at DESC, id DESC);
  CREATE INDEX changes_edit ON changes (edit_id);
  CREATE INDEX changes_waiting ON changes (seq) WHERE seq IS NULL;
  `,

  // 3. Free money needs to know what the person had. Before, it started from 0 every January when that
  // was missing. So it stays 0 for data from then, and only new people are asked.
  //
  // The server does the same with the same id, so it is one change everywhere. It is older than any
  // edit, so an amount that somebody entered on another device always wins.
  `
  INSERT INTO changes (id, edit_id, entity, entity_id, field, value, edited_at, device_id)
    SELECT '00000000-0000-7000-8002-000000000001', 'start-from-0', 'settings', '00000000-0000-7000-8000-000000000002', 'start', '{"month":"2027-01","minor":0}', 1, 'update'
    WHERE EXISTS (SELECT 1 FROM changes WHERE entity IN ('income_item', 'spending_item'))
      AND NOT EXISTS (SELECT 1 FROM changes WHERE entity = 'settings' AND field = 'start');
  `,
];
