import type { ChangingAmount, Postponement } from './income';
import type { AutoInvest } from './investments';
import type { InvoiceItem } from './invoices';
import type { Month, Schedule } from './months';
import type { PlanStart } from './plan';
import type { SetupUse, TaxRules } from './taxes';

/** The kinds of value that a field can have. Each one is saved, synced and replaced as a whole. */
export interface FieldTypes {
  text: string;
  boolean: boolean;
  /** A number of months, from 0 to 12. */
  months: number;
  month: Month;
  amount: ChangingAmount;
  schedule: Schedule;
  part: Postponement['part'];
  taxes: TaxRules;
  setupUses: SetupUse[];
  planStart: PlanStart;
  autoInvest: AutoInvest;
  invoiceItems: InvoiceItem[];
  /** A whole number from 1. */
  count: number;
}

/**
 * Every kind of object, with its fields. This is the one place to add a kind or a field: the types
 * below, the tables on the device and the checks on synced values all follow from it.
 */
export const KINDS = {
  /** A client or a job. `fakturoidClient` is its id there, or empty. */
  income_stream: { name: 'text', currency: 'text', paidAfter: 'months', fakturoidClient: 'text' },
  income_item: { streamId: 'text', name: 'text', amount: 'amount', schedule: 'schedule', reachesBank: 'boolean' },
  spending_item: { name: 'text', group: 'text', currency: 'text', amount: 'amount', schedule: 'schedule' },
  /** See Postponement. There is one for each item and month. */
  postponement: { itemId: 'text', month: 'month', part: 'part', to: 'month' },
  /** Its taxes are one value, so that a formula never comes without the name it uses. */
  tax_setup: { name: 'text', currency: 'text', taxes: 'taxes' },
  /**
   * What Fakturoid doesn't know about an invoice that was issued here, such as what of it reaches the bank.
   * It is saved before issuing, so there can be one without an invoice.
   */
  invoice: { items: 'invoiceItems' },
  /** Only one, with SETTINGS_ID. */
  settings: { taxSetups: 'setupUses', start: 'planStart', autoInvest: 'autoInvest', fakturoidRequests: 'count' },
} as const satisfies Record<string, Record<string, keyof FieldTypes>>;

/** The same on every device, so that they all edit the same object. */
export const SETTINGS_ID = '00000000-0000-7000-8000-000000000002';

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
