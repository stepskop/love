import type { ChangingAmount, Postponement } from './income';
import { isMonth, type Schedule } from './months';
import { KINDS, type Edit, type FieldTypes, type Kind, type OlderValue } from './objects';
import type { PlanStart } from './plan';
import type { SetupUse, TaxRules } from './taxes';
import { uuidv7 } from './uuid';

/** One field of one object, as it is stored and synced. */
export interface Change {
  id: string;
  /** The same for all changes that were saved together. */
  editId: string;
  entity: string;
  entityId: string;
  field: string;
  value: unknown;
  /** Milliseconds since 1970. */
  editedAt: number;
  deviceId: string;
}

/** Saved as a change like any field, so that deleting syncs, and can be undone. */
export const DELETED = 'deleted';

/** The most changes in one edit, and in one request. An edit is never split. */
export const MOST_AT_ONCE = 500;
/** In bytes of JSON. */
export const LARGEST_VALUE = 16 * 1024;

export const kinds = Object.keys(KINDS) as Kind[];
export const isKind = (text: string): text is Kind => Object.hasOwn(KINDS, text);

const RIGHT_SHAPE: { [T in keyof FieldTypes]: (value: unknown) => value is FieldTypes[T] } = {
  text: (value) => typeof value === 'string',
  boolean: (value) => typeof value === 'boolean',
  months: isMonthCount,
  month: isMonth,
  amount: isAmount,
  schedule: isSchedule,
  part: (value): value is Postponement['part'] => value === 'all' || isBetween(value, 1, Number.MAX_SAFE_INTEGER),
  taxes: isTaxes,
  setupUses: isSetupUses,
  planStart: (value): value is PlanStart => isMonth(asRecord(value).month) && Number.isSafeInteger(asRecord(value).minor),
};

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const isBetween = (value: unknown, least: number, most: number): value is number => Number.isInteger(value) && (value as number) >= least && (value as number) <= most;

function isMonthCount(value: unknown): value is number {
  return isBetween(value, 0, 12);
}

function isAmount(value: unknown): value is ChangingAmount {
  const { minor, changes = [] } = asRecord(value);
  return Number.isSafeInteger(minor) && Array.isArray(changes) && changes.every((one) => isMonth(asRecord(one).from) && Number.isSafeInteger(asRecord(one).minor));
}

function isSchedule(value: unknown): value is Schedule {
  const { kind, every, months, from, to, month } = asRecord(value);
  if (kind === 'once') return isMonth(month);
  if (!isMonth(from) || (to !== undefined && !isMonth(to))) return false;
  if (kind === 'months') return Array.isArray(months) && months.length > 0 && months.every((one) => isBetween(one, 1, 12));
  return kind === 'repeat' && isBetween(every, 1, Number.MAX_SAFE_INTEGER);
}

const isText = (value: unknown): value is string => typeof value === 'string';

function isTaxes(value: unknown): value is TaxRules {
  const { values, rules, yearlyIncomeLimit: limit } = asRecord(value);
  if (!Array.isArray(values) || !Array.isArray(rules) || (limit !== undefined && !isBetween(limit, 0, Number.MAX_SAFE_INTEGER))) return false;
  return values.map(asRecord).every(({ key, expression }) => isText(key) && isText(expression)) && rules.map(asRecord).every(isRule);
}

function isRule({ key, name, amount, per, collected, dueDay, dueMonth }: Record<string, unknown>): boolean {
  const { kind, minor, expression } = asRecord(amount);
  return (
    isText(key) &&
    isText(name) &&
    ((kind === 'fixed' && Number.isSafeInteger(minor)) || (kind === 'formula' && isText(expression))) &&
    (per === 'month' || per === 'year') &&
    (collected === 'before_payout' || collected === 'by_you') &&
    isBetween(dueDay, 1, 31) &&
    (dueMonth === undefined || isBetween(dueMonth, 1, 12))
  );
}

function isSetupUses(value: unknown): value is SetupUse[] {
  return Array.isArray(value) && value.map(asRecord).every(({ from, setupId }) => isMonth(from) && isText(setupId));
}

/** Values can come from another version of the app, so an unknown field or a wrong shape is possible. */
export function isValid(kind: Kind, field: string, value: unknown): boolean {
  if (field === DELETED) return typeof value === 'boolean';
  const fields: Record<string, keyof FieldTypes> = KINDS[kind];
  return Object.hasOwn(fields, field) && RIGHT_SHAPE[fields[field]!](value);
}

/** The one conflict rule: the newer edit wins, and the change id breaks a tie. */
export function isNewer(a: Version, b: Version): boolean {
  return a.editedAt === b.editedAt ? a.id > b.id : a.editedAt > b.editedAt;
}

/** The change that a value came from. */
export type Version = Pick<Change, 'id' | 'editedAt'>;

/** The current values of an object, and the change that each one came from. */
export interface Current {
  values: Record<string, unknown>;
  versions: Record<string, Version>;
}

/**
 * The object after one more change. The order in which changes are applied doesn't matter.
 * tables.ts in the app has the same rule in SQL. tests/sync.test.ts checks that they agree.
 */
export function applyChange(kind: Kind, current: Current, change: Change): Current {
  const { id, editedAt, field, value } = change;
  if (!isValid(kind, field, value)) return current;
  const version = current.versions[field];
  if (version && !isNewer(change, version)) return current;
  return {
    values: { ...current.values, [field]: value },
    versions: { ...current.versions, [field]: { id, editedAt } },
  };
}

/** The values that were replaced, newest first. */
export function olderValues<K extends Kind>(kind: K, changes: Change[]): OlderValue<K>[] {
  const seen = new Set<string>();
  return changes
    .filter(({ field, value }) => field !== DELETED && isValid(kind, field, value))
    .sort((a, b) => (isNewer(a, b) ? -1 : 1))
    .filter(({ field }) => seen.has(field) || !seen.add(field))
    .map(({ field, value, editedAt }) => ({ field, value, editedAt }) as OlderValue<K>);
}

type Unsaved = Pick<Change, 'entity' | 'entityId' | 'field' | 'value'>;

/** The fields that these edits change. Throws if they can't be saved, with a message for the user. */
export function changedFields(edits: Edit[]): Unsaved[] {
  const changed = edits.flatMap(({ kind, id, fields = {}, deleted }) =>
    Object.entries({ ...fields, ...(deleted !== undefined && { [DELETED]: deleted }) })
      .filter(([, value]) => value !== undefined)
      .map(([field, value]): Unsaved => ({ entity: kind, entityId: id, field, value })),
  );
  if (changed.length > MOST_AT_ONCE) throw new Error(`Save at most ${MOST_AT_ONCE} values at once`);
  for (const { value } of changed) {
    if (jsonBytes(value) > LARGEST_VALUE) throw new Error('This text is too long. Make it shorter.');
    if (!isStorable(value)) throw new Error('This text has a character that can’t be saved. Type it again.');
  }
  return changed;
}

/**
 * Makes the changes to save. replaced has the time of the current value of each field, if it has one.
 *
 * Normally an edit gets the time of the clock. If that clock is behind, the edit would look older
 * than the value on the screen and would be lost, so it is always placed after the value it replaces.
 */
export function makeChanges(
  fields: Unsaved[],
  replaced: (number | undefined)[],
  from: { editId: string; deviceId: string; now: number; randomBytes: (count: number) => Uint8Array },
): Change[] {
  return fields.map((field, i) => {
    const editedAt = Math.max(from.now, (replaced[i] ?? 0) + 1);
    // The id is made from the same time as the edit. If the server brings two edits back to the
    // same moment, because this clock was ahead, the ids still put them in the right order.
    return { id: uuidv7(editedAt, from.randomBytes(10)), editId: from.editId, ...field, editedAt, deviceId: from.deviceId };
  });
}

/** Postgres can't store a zero character, or half of a character that has two parts. */
export function isStorable(value: unknown): boolean {
  if (typeof value === 'string') return !/[\u0000\uD800-\uDFFF]/u.test(value);
  if (typeof value !== 'object' || value === null) return true;
  return Object.entries(value).every(([key, inner]) => isStorable(key) && isStorable(inner));
}

/** The size of the value as JSON in UTF-8. Counted by hand, because core has no TextEncoder. */
export function jsonBytes(value: unknown): number {
  let bytes = 0;
  for (const character of JSON.stringify(value)) {
    const code = character.codePointAt(0)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}
