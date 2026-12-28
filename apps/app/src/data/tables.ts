import { DELETED, KINDS, kinds, type FieldTypes, type Kind } from '@love/core';

/**
 * One table for each kind of object, with the current values as normal columns.
 *
 * The tables hold nothing of their own. They are worked out from the changes, so when a kind gets
 * a new field, they are thrown away and filled again, and need no migration.
 */

const LARGEST = Number.MAX_SAFE_INTEGER;

/** How each type of field is checked and stored. `value` is a column with JSON text. */
const TYPES: {
  [T in keyof FieldTypes]: {
    /** Values come from other devices, possibly on another app version, so wrong shapes are ignored. */
    valid: string;
    /** Column name after the field's name, its type, and where its value is in the JSON. */
    columns: [suffix: string, type: string, path: string][];
    read(row: Record<string, unknown>, field: string): FieldTypes[T] | undefined;
  };
} = {
  text: {
    valid: `json_type(value) = 'text'`,
    columns: [['', 'TEXT', '$']],
    read: (row, field) => (row[field] as string | null) ?? undefined,
  },
  boolean: {
    valid: `json_type(value) IN ('true', 'false')`,
    columns: [['', 'INTEGER', '$']],
    read: (row, field) => (row[field] === null ? undefined : row[field] === 1),
  },
  // The next two have several forms, so they are kept as JSON.
  amount: {
    valid: `CASE json_type(value) WHEN 'object' THEN CASE value ->> '$.kind'
      WHEN 'fixed' THEN json_type(value, '$.minor') IS 'integer' AND value ->> '$.minor' BETWEEN -${LARGEST} AND ${LARGEST}
      WHEN 'formula' THEN json_type(value, '$.expression') IS 'text' AND (
        json_type(value, '$.values') IS NULL
        OR json_type(value, '$.values') = 'array' AND NOT EXISTS (
          SELECT 1 FROM json_each(changes.value, '$.values') AS one
          WHERE CASE one.type WHEN 'object'
            THEN json_type(one.value, '$.key') IS NOT 'text' OR json_type(one.value, '$.expression') IS NOT 'text'
            ELSE true END))
      ELSE false END ELSE false END`,
    columns: [['', 'TEXT', '$']],
    read: readJson,
  },
  schedule: {
    valid: `CASE json_type(value) WHEN 'object' THEN CASE value ->> '$.kind'
      WHEN 'once' THEN ${isMonth('$.month')}
      WHEN 'repeat' THEN json_type(value, '$.every') IS 'integer' AND value ->> '$.every' BETWEEN 1 AND ${LARGEST}
        AND ${isMonth('$.from')} AND (json_type(value, '$.to') IS NULL OR ${isMonth('$.to')})
      ELSE false END ELSE false END`,
    columns: [['', 'TEXT', '$']],
    read: readJson,
  },
};

function isMonth(path: string): string {
  return `(json_type(value, '${path}') IS 'text' AND value ->> '${path}' GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'
    AND substr(value ->> '${path}', 6) BETWEEN '01' AND '12')`;
}

function readJson(row: Record<string, unknown>, field: string) {
  const text = row[field] as string | null;
  return text === null ? undefined : JSON.parse(text);
}

const fieldsOf = (kind: Kind) => Object.entries(KINDS[kind]) as [string, keyof FieldTypes][];

/** The conflict rule from core, see isNewer: the newer edit wins, and the change id breaks a tie. */
export const NEWEST_FIRST = 'edited_at DESC, id DESC';

/** Which JSON values are right for each field of a kind. The same as isValid in core. */
const validFields = (kind: Kind): [field: string, valid: string][] => [
  [DELETED, `json_type(value) IN ('true', 'false')`],
  ...fieldsOf(kind).map(([field, type]): [string, string] => [field, TYPES[type].valid]),
];

/** True for changes to a known field with a value of the right shape. */
export const validChange = (kind: Kind) =>
  validFields(kind)
    .map(([field, valid]) => `(field = '${field}' AND ${valid})`)
    .join(' OR ');

const createTable = (kind: Kind) => {
  const columns = fieldsOf(kind).flatMap(([field, type]) =>
    TYPES[type].columns.map(([suffix, sqlType]) => `${field}${suffix} ${sqlType}`),
  );
  return `CREATE TABLE ${kind} (id TEXT PRIMARY KEY NOT NULL, deleted INTEGER NOT NULL, ${columns.join(', ')})`;
};

/**
 * Fills the table from the changes: for every object, or only for the ids in a JSON list.
 *
 * It looks up the newest value of each field in the changes_field index, which is in this order.
 * So the time it takes depends on the number of objects, not on how often they were edited.
 */
export function refresh(kind: Kind, which: 'all' | 'listed'): string {
  const columns = fieldsOf(kind).flatMap(([field, type]) =>
    TYPES[type].columns.map(([suffix, , path]) => ({ name: field + suffix, value: `json_extract(${field}, '${path}')` })),
  );
  const newest = validFields(kind).map(
    ([field, valid]) => `(
      SELECT value FROM changes
      WHERE entity = '${kind}' AND entity_id = ids.id AND field = '${field}' AND ${valid}
      ORDER BY ${NEWEST_FIRST} LIMIT 1
    ) AS ${field}`,
  );
  const ids =
    which === 'all'
      ? `SELECT DISTINCT entity_id AS id FROM changes WHERE entity = '${kind}'`
      : `SELECT value AS id FROM json_each(?)`;
  return `
    INSERT OR REPLACE INTO ${kind} (id, deleted, ${columns.map((column) => column.name).join(', ')})
    SELECT id, coalesce(json_extract(deleted, '$'), 0), ${columns.map((column) => column.value).join(', ')}
    FROM (SELECT id, ${newest.join(', ')} FROM (${ids}) AS ids)
    WHERE coalesce(${validFields(kind).map(([field]) => field).join(', ')}) IS NOT NULL`;
}

/** Everything that decides what the tables look like. When it changes, they are built again. */
export const TABLES = JSON.stringify(kinds.map((kind) => [kind, createTable(kind), refresh(kind, 'all')]));

/** The statements that replace the tables, given the TABLES they were built with before. */
export function rebuild(before: string | undefined): string[] {
  const old = before ? (JSON.parse(before) as [kind: string][]) : [];
  return [
    ...old.map(([kind]) => `DROP TABLE IF EXISTS ${kind}`),
    ...kinds.flatMap((kind) => [createTable(kind), refresh(kind, 'all')]),
  ];
}

export function readFields(kind: Kind, row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(fieldsOf(kind).map(([field, type]) => [field, TYPES[type].read(row, field)]));
}
