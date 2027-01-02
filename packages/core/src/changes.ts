import type { ChangingAmount, Postponement } from './income';
import { LAST_DAY, type AutoInvest, type Override } from './investments';
import { isDate, isMonth, type Schedule } from './months';
import { KINDS, type Edit, type FieldTypes, type Kind, type OlderValue } from './objects';
import type { CorrectionAmount, PlanStart } from './plan';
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
  minor: (value): value is number => Number.isSafeInteger(value),
  amount: isAmount,
  schedule: isSchedule,
  part: (value): value is Postponement['part'] => value === 'all' || isBetween(value, 1, Number.MAX_SAFE_INTEGER),
  taxes: isTaxes,
  setupUses: isSetupUses,
  planStart: (value): value is PlanStart => isMonth(asRecord(value).month) && Number.isSafeInteger(asRecord(value).minor),
  correction: isCorrection,
  autoInvest: isAutoInvest,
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

/** Exactly one of the two, so that it is never unclear which one counts. */
function isCorrection(value: unknown): value is CorrectionAmount {
  const { set, by } = asRecord(value);
  return (Number.isSafeInteger(set) && by === undefined) || (Number.isSafeInteger(by) && set === undefined);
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

function isOverrides(value: unknown): value is Override[] {
  return (
    Array.isArray(value) &&
    value.map(asRecord).every(({ from, to, monthly }) => isMonth(from) && (to === undefined || (isMonth(to) && to >= from)) && isBetween(monthly, 0, Number.MAX_SAFE_INTEGER))
  );
}

function isAutoInvest(value: unknown): value is AutoInvest {
  const { currency, monthly, day, from, overrides, invested, goal, until, split } = asRecord(value);
  if (!isText(currency) || !isBetween(monthly, 0, Number.MAX_SAFE_INTEGER) || !isBetween(goal, 0, Number.MAX_SAFE_INTEGER)) return false;
  if (!isBetween(day, 1, LAST_DAY) || !isDate(until) || !Array.isArray(split)) return false;
  if ((from !== undefined && !isMonth(from)) || (overrides !== undefined && !isOverrides(overrides))) return false;
  if (invested !== undefined) {
    const { minor, on } = asRecord(invested);
    if (!isBetween(minor, 0, Number.MAX_SAFE_INTEGER) || !isDate(on)) return false;
  }
  return split.map(asRecord).every(
    ({ name, share, yearlyReturn, symbol, typed }) =>
      isText(name) && isBetween(share, 1, 100) && typeof yearlyReturn === 'number' && yearlyReturn > -1 && (symbol === undefined || isText(symbol)) && (typed === undefined || typeof typed === 'boolean'),
  );
}

/** Values can come from another version of the app, so an unknown field or a wrong shape is possible. */
export function isValid(kind: Kind, field: string, value: unknown): boolean {
  if (field === DELETED) return typeof value === 'boolean';
  const fields: Record<string, keyof FieldTypes> = KINDS[kind];
  // null takes a value away, so that an object can go back to not having it.
  return Object.hasOwn(fields, field) && (value === null || RIGHT_SHAPE[fields[field]!](value));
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
    .filter(({ field, value }) => (seen.has(field) || !seen.add(field)) && value !== null)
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

interface Origin {
  editId: string;
  deviceId: string;
  now: number;
  randomBytes: (count: number) => Uint8Array;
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
  from: Origin,
): Change[] {
  return fields.map((field, i) => {
    const editedAt = Math.max(from.now, (replaced[i] ?? 0) + 1);
    // The id is made from the same time as the edit. If the server brings two edits back to the
    // same moment, because this clock was ahead, the ids still put them in the right order.
    return { id: uuidv7(editedAt, from.randomBytes(10)), editId: from.editId, ...field, editedAt, deviceId: from.deviceId };
  });
}

/** The objects that these changes make, also the deleted ones. */
export function objectsFrom(changes: Change[]): Snapshot {
  const objects: Snapshot = new Map(kinds.map((kind) => [kind, new Map()]));
  const current = new Map<string, Current>();
  for (const change of changes) {
    if (!isKind(change.entity)) continue;
    const key = `${change.entity} ${change.entityId}`;
    const before = current.get(key) ?? { values: {}, versions: {} };
    const after = applyChange(change.entity, before, change);
    if (after === before) continue;
    current.set(key, after);
    const { [DELETED]: deleted = false, ...values } = after.values;
    objects.get(change.entity)!.set(change.entityId, { deleted: deleted as boolean, values });
  }
  return objects;
}

/** Every object of each kind, by its id. */
export type Snapshot = Map<Kind, Map<string, { deleted: boolean; values: Record<string, unknown> }>>;

/** What has to change to get from one to the other, one list for each object. A value that is only in `from` becomes null. */
function difference(from: Snapshot, to: Snapshot): Unsaved[][] {
  const lists: Unsaved[][] = [];
  for (const kind of kinds) {
    const [before, after] = [from.get(kind), to.get(kind)];
    for (const entityId of new Set([...(before?.keys() ?? []), ...(after?.keys() ?? [])])) {
      const [old, wanted] = [before?.get(entityId), after?.get(entityId)];
      // An object that isn't wanted keeps its values, in case somebody wants it back.
      const fields = wanted ? Object.keys(KINDS[kind]) : [];
      const changed = fields.filter((field) => JSON.stringify(old?.values[field] ?? null) !== JSON.stringify(wanted?.values[field] ?? null));
      const list: Unsaved[] = changed.map((field) => ({ entity: kind, entityId, field, value: wanted!.values[field] ?? null }));
      if ((old?.deleted ?? false) !== (wanted?.deleted ?? true)) list.push({ entity: kind, entityId, field: DELETED, value: wanted?.deleted ?? true });
      if (list.length > 0) lists.push(list);
    }
  }
  return lists;
}

/**
 * The changes that turn everything back to how a backup had it. `all` is every change there is now,
 * with the ones of the backup. The newer values stay in the history. One list for each edit.
 */
export function changesBackTo(backup: Change[], all: Change[], from: Pick<Origin, 'deviceId' | 'now' | 'randomBytes'>): Change[][] {
  const edits: Unsaved[][] = [];
  for (const list of difference(objectsFrom(all), objectsFrom(backup))) {
    const last = edits.at(-1);
    if (last && last.length + list.length <= MOST_AT_ONCE) last.push(...list);
    else edits.push([...list]);
  }
  const nameOf = ({ entity, entityId, field }: Unsaved) => `${entity} ${entityId} ${field}`;
  const latest = new Map<string, number>();
  for (const change of all) latest.set(nameOf(change), Math.max(change.editedAt, latest.get(nameOf(change)) ?? 0));
  return edits.map((edit) => makeChanges(edit, edit.map((one) => latest.get(nameOf(one))), { ...from, editId: uuidv7(from.now, from.randomBytes(10)) }));
}

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const isShortText = (value: unknown): value is string => isText(value) && value !== '' && value.length <= 64 && isStorable(value);

/** Whether this can be saved here and on the server, no matter what it means. For changes from a file. */
export function isChange(input: unknown): input is Change {
  const { id, editId, entity, entityId, field, value, editedAt, deviceId } = asRecord(input);
  return (
    [id, entityId].every((one) => isText(one) && UUID_V7.test(one)) &&
    [editId, entity, field, deviceId].every(isShortText) &&
    Number.isSafeInteger(editedAt) && (editedAt as number) > 0 &&
    value !== undefined && isStorable(value) && jsonBytes(value) <= LARGEST_VALUE
  );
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
