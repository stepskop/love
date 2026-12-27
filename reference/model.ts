/**
 * Love: core data model. A starting point, not finished: adjust names where the app needs it.
 *
 *   IncomeSource -> IncomeRule -> IncomeEvent -> TaxSetup -> TaxEntry -> CashLine
 *   (stored)        (stored)      (derived)      (stored)    (derived)   (derived)
 *
 * There is no country-specific tax code. A tax is a rule with a fixed amount or a formula,
 * just like income. Paušální daň, paušální výdaje and employee are templates: plain data
 * that is copied into a setup and can then be edited.
 */

export type Id = string;
export type IsoDate = string; // 2027-01-18
export type Month = string; // 2027-01
/** Integer in the smallest unit (haléře, cents). Never a float. */
export interface Money { minor: number; currency: string }
/** `to` is inclusive; missing means still valid. */
export interface Validity { from: IsoDate; to?: IsoDate }

/** Shared by income, taxes and spending. The formula language is in formula.ts. */
export type Amount = { kind: 'fixed'; value: number } | { kind: 'formula'; expression: string };
/** A named number or formula that later formulas can use. Evaluated in order, so cycles are impossible. */
export interface NamedValue { key: string; expression: string }

export type Schedule =
  | { kind: 'monthly'; day: number }
  | { kind: 'every_n_months'; n: number; firstMonth: Month; day: number }
  | { kind: 'once'; on: IsoDate };

// ---------- Income ----------

export interface IncomeSource { id: Id; name: string; currency: string; validity: Validity; values: NamedValue[] }

export interface IncomeRule {
  id: Id;
  sourceId: Id;
  name: string;
  amount: Amount; // negative for deductions
  schedule: Schedule;
  validity: Validity;
  paymentDelayDays: number;
  /** Office rental is { onDocument: true, toBank: false, taxable: true }. */
  effect: { onDocument: boolean; toBank: boolean; taxable: boolean };
}

/** A change to one occurrence. The rule stays untouched, so plans can be compared and undone. */
export type Adjustment = { id: Id; ruleId: Id; occurrence: Month } & (
  | { kind: 'postpone'; part: 'all' | Money; paidOn: IsoDate }
  | { kind: 'set_amount'; value: Money }
  | { kind: 'skip' }
);

export interface IncomeEvent {
  id: Id;
  ruleId: Id;
  sourceId: Id;
  documentedOn: IsoDate;
  paidOn: IsoDate; // taxes count income by this date
  onDocument: Money;
  toBank: Money;
  taxable: Money;
  state: 'planned' | 'documented' | 'paid';
}

// ---------- Taxes ----------

export interface TaxRule {
  /** Other formulas can use this rule's result by its key. */
  key: string;
  name: string;
  amount: Amount;
  /** Decides what `income` means in the formula: this month's or the whole year's. */
  per: 'month' | 'year';
  /** before_payout: never reaches the bank (employee). by_you: you pay it yourself on `dueDay`. */
  collected: 'before_payout' | 'by_you';
  dueDay: number;
  /** Yearly rules only: month of the following year in which it is paid. */
  dueMonth?: number;
}

export interface TaxSetup {
  id: Id;
  name: string;
  currency: string;
  values: NamedValue[];
  rules: TaxRule[];
  /** Optional. Draws the limit bar and powers "postpone income". */
  yearlyIncomeLimit?: number;
  /** Which template it was copied from. Information only. */
  copiedFrom?: string;
}

/**
 * Which setup is in use, from when, and for which income. Any number of setups can exist only for comparison.
 * A job and a business side by side are two assignments. New rates next year are a new copy and a new assignment.
 */
export interface TaxAssignment { id: Id; setupId: Id; sources: 'all' | Id[]; validity: Validity }

export interface TaxEntry {
  ruleKey: string;
  name: string;
  period: Month | string; // '2027-01' or '2027'
  dueOn: IsoDate;
  collected: TaxRule['collected'];
  amount: Money;
}

// ---------- Spending, documents, investments ----------

export interface SpendingRule { id: Id; name: string; category: string; currency: string; amount: Amount; schedule: Schedule; validity: Validity }

export interface ExternalRef { provider: string; externalId: string; syncedAt: string }
export interface IncomeDocument {
  id: Id;
  sourceId: Id;
  issuedOn: IsoDate;
  dueOn?: IsoDate;
  paidOn?: IsoDate;
  lines: { eventId?: Id; label: string; onDocument: Money; toBank: Money }[];
  external?: ExternalRef; // Fakturoid
}
export interface InvestmentAccount { id: Id; name: string; external?: ExternalRef /* Trading 212 */ }
export interface HoldingSnapshot {
  accountId: Id;
  takenAt: string;
  cash: Money;
  positions: { instrumentId: string; name: string; quantity: string; cost: Money; value: Money }[];
}

// ---------- Connected services: called only on request, and counted ----------

export interface Connection {
  id: Id;
  provider: 'fakturoid' | 'trading212';
  /** Fakturoid: 1500 a month on the Zdarma and Na lehko plans. Trading 212 has no monthly limit. */
  monthlyRequestLimit?: number;
  /** Screens show saved data from this time until the user presses Refresh. */
  lastSyncedAt?: string;
}
/** One row per HTTP call, failed ones and each page of a list included. Written before the call is sent. */
export interface ApiRequest {
  id: Id;
  connectionId: Id;
  sentAt: string;
  reason: 'refresh' | 'issue_invoice' | 'load_clients';
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  status?: number;
  /** Trading 212 only: do not call this path again before this time. */
  retryAfter?: string;
}
/** Typed in by the user. The Trading 212 API does not expose AutoInvest, so nothing here is read from it. */
export interface AutoInvestPlan {
  id: Id;
  accountId: Id;
  monthly: Money; // in the account's currency
  dayOfMonth: number; // 1 to 28
  goal?: { amount: Money; by: IsoDate };
  /** Whole percents that add up to 100. Synced as one value, see docs/architecture.md. */
  split: { instrumentId: string; share: number }[];
}
/** Average yearly growth over the last 5 years, in the account's currency. From a price source, not Trading 212. */
export interface InstrumentReturn { instrumentId: string; yearlyRate: number; from: IsoDate; to: IsoDate; source: string }

// ---------- What the Overview reads ----------

export interface CashLine { on: IsoDate; kind: 'income' | 'tax' | 'spending' | 'investment'; amount: Money; originId: Id }
