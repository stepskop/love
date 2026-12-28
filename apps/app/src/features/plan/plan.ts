import {
  calculateSpending, PlanError, SETTINGS_ID, taxesInUse,
  type IncomeStream, type Plan, type SetupUse, type SpendingItem, type SpendingYear, type Stored, type TaxSetup,
} from '@love/core';

import type { Store } from '../../data/store';
import { toStreams } from '../income/income';
import { CURRENCY } from '../items/items';

export interface Unreadable {
  id: string;
  name: string;
}

/** Everything that is saved and that the plan is calculated from. */
export interface PlanData {
  streams: IncomeStream[];
  spending: SpendingItem[];
  setups: TaxSetup[];
  uses: SetupUse[];
  /** From a newer version of the app, so this one can't count it. */
  unreadable: { spending: Unreadable[]; setups: Unreadable[] };
}

export async function readPlan(store: Store): Promise<PlanData> {
  const [streams, items, spending, setups, settings] = await Promise.all([
    store.list('income_stream'),
    store.list('income_item'),
    store.list('spending_item'),
    store.list('tax_setup'),
    store.list('settings'),
  ]);
  return toPlanData(toStreams(streams, items), spending, setups, settings);
}

export function toPlanData(streams: IncomeStream[], spending: Stored<'spending_item'>[], setups: Stored<'tax_setup'>[], settings: Stored<'settings'>[]): PlanData {
  return {
    streams,
    spending: spending.flatMap((one) => wholeSpending(one) ?? []),
    setups: setups.flatMap((one) => wholeSetup(one) ?? []),
    uses: settings.find(({ id }) => id === SETTINGS_ID)?.taxSetups ?? [],
    unreadable: { spending: named(spending.filter((one) => !wholeSpending(one))), setups: named(setups.filter((one) => !wholeSetup(one))) },
  };
}

const named = (all: { id: string; name: string | undefined }[]) => all.map(({ id, name = '' }) => ({ id, name }));

/** Everything is saved together, so a value is only missing when it is from a newer version. */
function wholeSpending({ id, name, group, currency, amount, schedule }: Stored<'spending_item'>): SpendingItem | undefined {
  if (name === undefined || group === undefined || !amount || !schedule || currency !== CURRENCY) return undefined;
  return { id, name, group, currency, amount, schedule };
}

function wholeSetup({ id, name, currency, taxes }: Stored<'tax_setup'>): TaxSetup | undefined {
  if (name === undefined || !taxes || currency !== CURRENCY) return undefined;
  return { id, name, currency, ...taxes };
}

/** Throws a PlanError when the setup in use is missing. */
export function toPlan({ streams, spending, setups, uses }: Omit<PlanData, 'unreadable'>, year: number): Plan {
  return {
    currency: CURRENCY,
    rates: {},
    start: `${year}-01`,
    startingBalance: 0,
    streams,
    postponements: [],
    taxes: taxesInUse(uses, setups),
    spending,
    investing: [],
  };
}

/** What the person typed can be impossible to calculate. The message says what to fix. */
export function attempt<T>(calculate: () => T): { result: T; problem?: undefined } | { result?: undefined; problem: string } {
  try {
    return { result: calculate() };
  } catch (error) {
    if (error instanceof PlanError) return { problem: `${error.message}.` };
    throw error;
  }
}

/** With a problem in the taxes, spending is still right, but `income` and `free` are before tax. */
export function yearOfSpending(data: Omit<PlanData, 'unreadable'>, year: number): SpendingYear & { problem?: string } {
  const { result, problem } = attempt(() => calculateSpending(toPlan(data, year), year));
  return result ?? { ...calculateSpending(toPlan({ ...data, uses: [] }, year), year), problem };
}
