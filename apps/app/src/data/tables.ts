import { DELETED, KINDS, kinds, LAST_DAY, type FieldTypes, type Kind } from '@love/core';

/**
 * One table for each kind of object, with the current values as normal columns.
 *
 * The tables hold nothing of their own. They are worked out from the changes, so when a kind gets
 * a new field, they are thrown away and filled again, and need no migration.
 *
 * Names are in quotes, because a field can be a word of SQL, such as "group".
 */

const LARGEST = Number.MAX_SAFE_INTEGER;

const isDay = (path: string) => `json_type(value, '${path}') IS 'text' AND value ->> '${path}' GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(value ->> '${path}', '+0 days') IS value ->> '${path}'`;
const FROM_TO = `${isMonth('$.from')} AND (json_type(value, '$.to') IS NULL OR ${isMonth('$.to')})`;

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
  months: {
    valid: `CASE json_type(value) WHEN 'integer' THEN value ->> '$' BETWEEN 0 AND 12 ELSE false END`,
    columns: [['', 'INTEGER', '$']],
    read: (row, field) => (row[field] as number | null) ?? undefined,
  },
  month: {
    valid: isMonth('$'),
    columns: [['', 'TEXT', '$']],
    read: (row, field) => (row[field] as string | null) ?? undefined,
  },
  minor: {
    valid: isWhole('$'),
    columns: [['', 'INTEGER', '$']],
    read: (row, field) => (row[field] as number | null) ?? undefined,
  },
  part: {
    valid: `CASE json_type(value) WHEN 'text' THEN value ->> '$' = 'all' WHEN 'integer' THEN value ->> '$' BETWEEN 1 AND ${LARGEST} ELSE false END`,
    columns: [['', 'BLOB', '$']], // Keeps a number a number.
    read: (row, field) => (row[field] as 'all' | number | null) ?? undefined,
  },
  // The rest have parts that can be missing, so they are kept as JSON.
  amount: {
    valid: `CASE json_type(value) WHEN 'object' THEN ${isWhole('$.minor')} AND (
        json_type(value, '$.changes') IS NULL
        OR json_type(value, '$.changes') = 'array' AND NOT EXISTS (
          SELECT 1 FROM json_each(changes.value, '$.changes') AS one
          WHERE CASE one.type WHEN 'object' THEN NOT (${isMonth('$.from', 'one.value')} AND ${isWhole('$.minor', 'one.value')}) ELSE true END))
      ELSE false END`,
    columns: [['', 'TEXT', '$']],
    read: readJson,
  },
  schedule: {
    valid: `CASE json_type(value) WHEN 'object' THEN CASE value ->> '$.kind'
      WHEN 'once' THEN ${isMonth('$.month')}
      WHEN 'repeat' THEN json_type(value, '$.every') IS 'integer' AND value ->> '$.every' BETWEEN 1 AND ${LARGEST} AND ${FROM_TO}
      WHEN 'months' THEN json_type(value, '$.months') IS 'array' AND json_array_length(value, '$.months') > 0 AND ${FROM_TO}
        AND NOT EXISTS (SELECT 1 FROM json_each(changes.value, '$.months') AS one WHERE one.type != 'integer' OR one.value NOT BETWEEN 1 AND 12)
      ELSE false END ELSE false END`,
    columns: [['', 'TEXT', '$']],
    read: readJson,
  },
  taxes: {
    valid: `CASE json_type(value) WHEN 'object' THEN
      ${eachIs('$.values', `${isText('$.key')} AND ${isText('$.expression')}`)}
      AND ${eachIs(
        '$.rules',
        `${isText('$.key')} AND ${isText('$.name')}
        AND CASE json_type(one.value, '$.amount') WHEN 'object' THEN CASE one.value ->> '$.amount.kind'
          WHEN 'fixed' THEN ${isWhole('$.amount.minor', 'one.value')} WHEN 'formula' THEN ${isText('$.amount.expression')} ELSE false END ELSE false END
        AND ${isText('$.per')} AND one.value ->> '$.per' IN ('month', 'year')
        AND ${isText('$.collected')} AND one.value ->> '$.collected' IN ('before_payout', 'by_you')
        AND ${isFrom1To('$.dueDay', 31)} AND (json_type(one.value, '$.dueMonth') IS NULL OR ${isFrom1To('$.dueMonth', 12)})`,
      )}
      AND (json_type(value, '$.yearlyIncomeLimit') IS NULL OR ${isWhole('$.yearlyIncomeLimit')} AND value ->> '$.yearlyIncomeLimit' >= 0)
      ELSE false END`,
    columns: [['', 'TEXT', '$']],
    read: readJson,
  },
  setupUses: {
    valid: eachIs('$', `${isMonth('$.from', 'one.value')} AND ${isText('$.setupId')}`),
    columns: [['', 'TEXT', '$']],
    read: readJson,
  },
  planStart: {
    valid: `CASE json_type(value) WHEN 'object' THEN ${isMonth('$.month')} AND ${isWhole('$.minor')} ELSE false END`,
    columns: [['', 'TEXT', '$']],
    read: readJson,
  },
  correction: {
    valid: `CASE json_type(value) WHEN 'object' THEN ${isWhole('$.set')} IS TRUE AND json_type(value, '$.by') IS NULL OR ${isWhole('$.by')} IS TRUE AND json_type(value, '$.set') IS NULL ELSE false END`,
    columns: [['', 'TEXT', '$']],
    read: readJson,
  },
  autoInvest: {
    valid: `CASE json_type(value) WHEN 'object' THEN coalesce(
      json_type(value, '$.currency') IS 'text' AND ${isWhole('$.monthly')} AND value ->> '$.monthly' >= 0 AND ${isWhole('$.goal')} AND value ->> '$.goal' >= 0
      AND json_type(value, '$.day') IS 'integer' AND value ->> '$.day' BETWEEN 1 AND ${LAST_DAY}
      AND ${isDay('$.until')}
      AND (json_type(value, '$.from') IS NULL OR ${isMonth('$.from')})
      AND (json_type(value, '$.invested') IS NULL OR (${isWhole('$.invested.minor')} AND value ->> '$.invested.minor' >= 0 AND ${isDay('$.invested.on')}))
      AND (json_type(value, '$.overrides') IS NULL OR ${eachIs('$.overrides', `${isMonth('$.from', 'one.value')} AND ${isWhole('$.monthly', 'one.value')} AND one.value ->> '$.monthly' >= 0
        AND (json_type(one.value, '$.to') IS NULL OR (${isMonth('$.to', 'one.value')} AND one.value ->> '$.to' >= one.value ->> '$.from'))`)})
      AND ${eachIs('$.split', `${isText('$.name')} AND ${isFrom1To('$.share', 100)} AND json_type(one.value, '$.yearlyReturn') IN ('integer', 'real') AND one.value ->> '$.yearlyReturn' > -1`)}, false) ELSE false END`,
    columns: [['', 'TEXT', '$']],
    read: readJson,
  },
};

/** A list in which everything is an object that fits. In `condition`, `one.value` is the object. */
function eachIs(path: string, condition: string): string {
  return `(json_type(value, '${path}') IS 'array' AND NOT EXISTS (
    SELECT 1 FROM json_each(changes.value, '${path}') AS one WHERE CASE one.type WHEN 'object' THEN NOT coalesce(${condition}, false) ELSE true END))`;
}

function isText(path: string): string {
  return `json_type(one.value, '${path}') IS 'text'`;
}

function isFrom1To(path: string, most: number): string {
  return `(json_type(one.value, '${path}') IS 'integer' AND one.value ->> '${path}' BETWEEN 1 AND ${most})`;
}

function isMonth(path: string, value = 'value'): string {
  return `(json_type(${value}, '${path}') IS 'text' AND ${value} ->> '${path}' GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'
    AND substr(${value} ->> '${path}', 6) BETWEEN '01' AND '12')`;
}

function isWhole(path: string, value = 'value'): string {
  return `(json_type(${value}, '${path}') IS 'integer' AND ${value} ->> '${path}' BETWEEN -${LARGEST} AND ${LARGEST})`;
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
  ...fieldsOf(kind).map(([field, type]): [string, string] => [field, `(json_type(value) = 'null' OR ${TYPES[type].valid})`]),
];

/** True for changes to a known field with a value of the right shape. */
export const validChange = (kind: Kind) =>
  validFields(kind)
    .map(([field, valid]) => `(field = '${field}' AND ${valid})`)
    .join(' OR ');

const createTable = (kind: Kind) => {
  const columns = fieldsOf(kind).flatMap(([field, type]) =>
    TYPES[type].columns.map(([suffix, sqlType]) => `"${field}${suffix}" ${sqlType}`),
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
    TYPES[type].columns.map(([suffix, , path]) => ({ name: field + suffix, value: `json_extract("${field}", '${path}')` })),
  );
  const newest = validFields(kind).map(
    ([field, valid]) => `(
      SELECT value FROM changes
      WHERE entity = '${kind}' AND entity_id = ids.id AND field = '${field}' AND ${valid}
      ORDER BY ${NEWEST_FIRST} LIMIT 1
    ) AS "${field}"`,
  );
  const ids =
    which === 'all'
      ? `SELECT DISTINCT entity_id AS id FROM changes WHERE entity = '${kind}'`
      : `SELECT value AS id FROM json_each(?)`;
  return `
    INSERT OR REPLACE INTO ${kind} (id, deleted, ${columns.map((column) => `"${column.name}"`).join(', ')})
    SELECT id, coalesce(json_extract(deleted, '$'), 0), ${columns.map((column) => column.value).join(', ')}
    FROM (SELECT id, ${newest.join(', ')} FROM (${ids}) AS ids)
    WHERE coalesce(${validFields(kind).map(([field]) => `"${field}"`).join(', ')}) IS NOT NULL`;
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
