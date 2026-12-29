// Checks what comes in from the network. TypeScript's types say nothing about that.
import {
  changedFields,
  isKind,
  isStorable,
  isValid,
  jsonBytes,
  LARGEST_VALUE,
  MOST_AT_ONCE,
  type Change,
  type Edit,
  type Kind,
} from '@love/core';

/** The request is wrong. The message is sent back. */
export class BadRequest extends Error {
  readonly statusCode = 400;
}

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const OTHER_VERSION = 'This page is from another version of Love. Reload it.';

export function checkChanges(body: unknown): Change[] {
  const { changes } = record(body, 'The request');
  if (!Array.isArray(changes)) throw new BadRequest('changes must be a list');
  if (changes.length > MOST_AT_ONCE) throw new BadRequest(`Send at most ${MOST_AT_ONCE} changes at once`);
  return changes.map((change, i) => checkChange(change, `Change ${i + 1}`));
}

/** A whole backup, which can have any number of changes. */
export function checkBackup(body: unknown): Change[] {
  const { changes } = record(body, 'The request');
  if (!Array.isArray(changes) || changes.length === 0) throw new BadRequest('changes must be a list');
  return changes.map((change, i) => checkChange(change, `Change ${i + 1}`));
}

/**
 * Looks at the size and shape only. A device can have a newer version of the app than the server,
 * so an unknown kind or field is saved, and shown once the server is updated.
 */
function checkChange(input: unknown, name: string): Change {
  const change = record(input, name);
  const { value, editedAt } = change;
  if (value === undefined) throw new BadRequest(`${name}: value is missing`);
  if (jsonBytes(value) > LARGEST_VALUE) throw new BadRequest(`${name}: value is larger than ${LARGEST_VALUE} bytes`);
  if (!isStorable(value)) throw new BadRequest(`${name}: value has a character that can't be saved`);
  if (!Number.isSafeInteger(editedAt) || (editedAt as number) <= 0) {
    throw new BadRequest(`${name}: editedAt must be a whole number above 0`);
  }
  return {
    id: uuid(change.id, `${name}: id`),
    editId: text(change.editId, `${name}: editId`),
    entity: text(change.entity, `${name}: entity`),
    entityId: uuid(change.entityId, `${name}: entityId`),
    field: text(change.field, `${name}: field`),
    value,
    editedAt: editedAt as number,
    deviceId: text(change.deviceId, `${name}: deviceId`),
  };
}

/** The browser gets its page from this server, so here every kind, field and value must be known. */
export function checkEdits(body: unknown): { editId: string; edits: Edit[] } {
  const { editId, edits } = record(body, 'The request');
  if (!Array.isArray(edits)) throw new BadRequest('edits must be a list');
  const checked = {
    editId: uuid(editId, 'editId'),
    edits: edits.map((input, i) => {
      const name = `Edit ${i + 1}`;
      const { kind, id, fields = {}, deleted } = record(input, name);
      const known = checkKind(kind);
      if (deleted !== undefined && typeof deleted !== 'boolean') throw new BadRequest(`${name}: deleted must be true or false`);
      for (const [field, value] of Object.entries(record(fields, `${name}: fields`))) {
        // deleted has its own place, so it isn't a field here.
        if (field === 'deleted' || !isValid(known, field, value)) throw new BadRequest(OTHER_VERSION);
      }
      return { kind: known, id: uuid(id, `${name}: id`), fields, deleted } as Edit;
    }),
  };
  try {
    changedFields(checked.edits);
  } catch (error) {
    throw new BadRequest((error as Error).message); // Too much, too long, or not storable.
  }
  return checked;
}

export function checkKind(kind: unknown): Kind {
  if (typeof kind !== 'string' || !isKind(kind)) throw new BadRequest(OTHER_VERSION);
  return kind;
}

export function uuid(value: unknown, name: string): string {
  if (typeof value !== 'string' || !UUID_V7.test(value)) throw new BadRequest(`${name} must be a lowercase UUIDv7`);
  return value;
}

export function checkSeq(value: unknown): number {
  const seq = Number(value ?? 0);
  if (value === '' || !Number.isSafeInteger(seq) || seq < 0) throw new BadRequest('after must be a whole number, 0 or more');
  return seq;
}

function text(value: unknown, name: string): string {
  if (typeof value !== 'string' || value === '' || value.length > 64 || !isStorable(value)) {
    throw new BadRequest(`${name} must have 1 to 64 characters`);
  }
  return value;
}

function record(value: unknown, name: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new BadRequest(`${name} must be an object`);
  return value as Record<string, unknown>;
}
