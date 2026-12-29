import { isChange, objectsFrom, type Change } from '@love/core';

const APP = 'Love';
const VERSION = 1;

/** One file with everything, also what was replaced or deleted. */
export function toBackup(changes: Change[], now: number): { name: string; text: string } {
  const at = new Date(now);
  const day = [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
  return { name: `love-backup-${day}.json`, text: JSON.stringify({ app: APP, version: VERSION, savedAt: at.toISOString(), changes }) };
}

/** Throws with a message for the person, before anything is changed. */
export function readBackup(text: string): { savedAt: number; changes: Change[] } {
  let file: { app?: unknown; version?: unknown; savedAt?: unknown; changes?: unknown } | null;
  try {
    file = JSON.parse(text);
  } catch {
    file = null;
  }
  if (file?.app !== APP) throw new Error('This file isn’t a backup of Love. Choose one named love-backup.');
  if (typeof file.version !== 'number' || file.version > VERSION) throw new Error('This backup is from a newer version of Love. Update the app first.');
  const { changes } = file;
  const savedAt = Date.parse(String(file.savedAt));
  if (Array.isArray(changes) && changes.length === 0) throw new Error('This backup is empty.');
  if (!Array.isArray(changes) || !changes.every(isChange) || Number.isNaN(savedAt)) throw new Error('This backup is damaged. Choose another one.');
  return {
    savedAt,
    changes: changes.map(({ id, editId, entity, entityId, field, value, editedAt, deviceId }) => ({ id, editId, entity, entityId, field, value, editedAt, deviceId })),
  };
}

/** Whether there is anything that a person would miss. */
export const hasData = (changes: Change[]) => [...objectsFrom(changes).values()].some((objects) => [...objects.values()].some(({ deleted }) => !deleted));

export const lastChanged = (changes: Change[]) => changes.reduce((last, { editedAt }) => Math.max(last, editedAt), 0);
