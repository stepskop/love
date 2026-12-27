/** One field of one item. See "Sync" in docs/architecture.md. */
export interface Change {
  /** UUIDv7, lowercase. */
  id: string;
  entity: string;
  entityId: string;
  field: string;
  /** Any JSON value. Money and its currency are one value, so they can't be split by a conflict. */
  value: unknown;
  /** Milliseconds since 1970. */
  editedAt: number;
  deviceId: string;
}

/** Deleting is a change to this field, so it syncs, and can be undone, like any other change. */
export const DELETED = 'deleted';

/** The one conflict rule: the newer edit wins, and the change id breaks a tie. */
export function isNewer(a: Change, b: Change): boolean {
  return a.editedAt === b.editedAt ? a.id > b.id : a.editedAt > b.editedAt;
}

/**
 * When a new edit was made, given the value it replaces.
 *
 * Normally this is the device's clock. If that clock is behind, the edit would look older than the
 * value on the screen and would be lost, so it is always placed after the value it replaces.
 */
export function nextEditedAt(now: number, replaced?: Change): number {
  return replaced ? Math.max(now, replaced.editedAt + 1) : now;
}

export interface Item {
  id: string;
  deleted: boolean;
  /** Every change to a field, the current value first and older ones after it. */
  fields: Record<string, Change[]>;
}

/** Builds the items from their changes. The order the changes arrive in makes no difference. */
export function buildItems(changes: Change[], entity: string): Item[] {
  const items = new Map<string, Map<string, Change[]>>();
  for (const change of changes) {
    if (change.entity !== entity) continue;
    const fields = items.get(change.entityId) ?? new Map<string, Change[]>();
    items.set(change.entityId, fields);
    fields.set(change.field, [...(fields.get(change.field) ?? []), change]);
  }
  return [...items]
    .map(([id, fields]) => {
      for (const list of fields.values()) list.sort((a, b) => (isNewer(a, b) ? -1 : 1));
      return { id, deleted: fields.get(DELETED)?.[0]?.value === true, fields: Object.fromEntries(fields) };
    })
    .sort((a, b) => (a.id < b.id ? -1 : 1));
}
