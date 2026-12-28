import type { ChangingAmount } from './income';
import type { Schedule } from './months';

/** The kinds of value that a field can have. Each one is saved, synced and replaced as a whole. */
export interface FieldTypes {
  text: string;
  boolean: boolean;
  /** A number of months, from 0 to 12. */
  months: number;
  amount: ChangingAmount;
  schedule: Schedule;
}

/**
 * Every kind of object, with its fields. This is the one place to add a kind or a field: the types
 * below, the tables on the device and the checks on synced values all follow from it.
 */
export const KINDS = {
  /** A client or a job. */
  income_stream: { name: 'text', currency: 'text', paidAfter: 'months' },
  income_item: { streamId: 'text', name: 'text', amount: 'amount', schedule: 'schedule', reachesBank: 'boolean' },
  spending_item: { name: 'text', group: 'text', currency: 'text', amount: 'amount', schedule: 'schedule' },
} as const satisfies Record<string, Record<string, keyof FieldTypes>>;

export type Kind = keyof typeof KINDS;

type FieldsOf<K extends Kind> = (typeof KINDS)[K];

/** What an object of each kind holds. */
export type Objects = {
  [K in Kind]: { -readonly [F in keyof FieldsOf<K>]: FieldTypes[FieldsOf<K>[F] & keyof FieldTypes] };
};

/**
 * An object as it is on the device. A field can be missing: another device may run an older version
 * of the app that doesn't have the field yet.
 */
export type Stored<K extends Kind> = { id: string } & { [F in keyof Objects[K]]: Objects[K][F] | undefined };

/** What to change about one object. Fields that are left out stay as they are. */
export type Edit = {
  [K in Kind]: { kind: K; id: string; fields?: Partial<Objects[K]>; deleted?: boolean };
}[Kind];

/** A value that was replaced. */
export type OlderValue<K extends Kind> = {
  [F in keyof Objects[K]]: { field: F; value: Objects[K][F]; editedAt: number };
}[keyof Objects[K]];
