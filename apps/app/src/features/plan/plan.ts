import type { Portfolio } from '@love/connections';
import {
  calculateSpending, investingOf, PlanError, SETTINGS_ID, taxesInUse,
  type AutoInvest, type IncomeStream, type Plan, type PlanStart, type Postponement, type SetupUse, type SpendingItem, type SpendingYear, type Stored, type TaxSetup,
} from '@love/core';

import type { Store } from '../../data/store';
import { toStreams } from '../income/income';
import { CURRENCY } from '../items/items';

export interface Unreadable {
  id: string;
  name: string;
}

export type SavedPostponement = Postponement & { id: string };

/** Everything that is saved and that the plan is calculated from. */
export interface PlanData {
  streams: IncomeStream[];
  spending: SpendingItem[];
  setups: TaxSetup[];
  uses: SetupUse[];
  postponements: SavedPostponement[];
  /** Missing until it is filled in. */
  start?: PlanStart;
  autoInvest?: AutoInvest;
  /** Not saved here, they come with the portfolio. See `withRate`. */
  rates?: Plan['rates'];
  /** From a newer version of the app, so this one can't count it. */
  unreadable: { spending: Unreadable[]; setups: Unreadable[] };
}

export async function readPlan(store: Store): Promise<PlanData> {
  const [streams, items, spending, setups, settings, postponements] = await Promise.all([
    store.list('income_stream'),
    store.list('income_item'),
    store.list('spending_item'),
    store.list('tax_setup'),
    store.list('settings'),
    store.list('postponement'),
  ]);
  return toPlanData(toStreams(streams, items), spending, setups, settings, postponements);
}

export function toPlanData(
  streams: IncomeStream[],
  spending: Stored<'spending_item'>[],
  setups: Stored<'tax_setup'>[],
  settings: Stored<'settings'>[],
  postponements: Stored<'postponement'>[],
): PlanData {
  const { taxSetups = [], start, autoInvest } = settings.find(({ id }) => id === SETTINGS_ID) ?? {};
  return {
    streams,
    spending: spending.flatMap((one) => wholeSpending(one) ?? []),
    setups: setups.flatMap((one) => wholeSetup(one) ?? []),
    uses: taxSetups,
    ...(start && { start }),
    ...(autoInvest && { autoInvest }),
    postponements: onePerMonth(postponements.flatMap((one) => wholePostponement(one) ?? [])),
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

function wholePostponement({ id, itemId, month, part, to }: Stored<'postponement'>): SavedPostponement | undefined {
  if (itemId === undefined || month === undefined || part === undefined || to === undefined || to <= month) return undefined;
  return { id, itemId, month, part, to };
}

/** Two devices can postpone the same payment while they are offline. Only the later one counts, or parts would be moved twice. */
const onePerMonth = (all: SavedPostponement[]) => [...new Map(all.map((one) => [`${one.itemId} ${one.month}`, one])).values()];

/** Adds the exchange rate that came with the portfolio. */
export const withRate = (data: PlanData, portfolio: Pick<Portfolio, 'rate'> | undefined): PlanData =>
  portfolio?.rate ? { ...data, rates: { [portfolio.rate.currency]: portfolio.rate.perUnit } } : data;

/** Whether investing can be taken off free money, or is still waiting for an exchange rate. */
export const canCount = ({ autoInvest, rates = {} }: Pick<PlanData, 'autoInvest' | 'rates'>) =>
  autoInvest !== undefined && (autoInvest.currency === CURRENCY || rates[autoInvest.currency] !== undefined);

/** Throws a PlanError when the setup in use is missing. */
export function toPlan({ streams, spending, setups, uses, postponements, start, autoInvest, rates = {} }: Omit<PlanData, 'unreadable'>, year: number): Plan {
  const first = `${year}-01`;
  const investing = autoInvest && canCount({ autoInvest, rates }) && investingOf(autoInvest, start && start.month < first ? start.month : first);
  return {
    currency: CURRENCY,
    rates,
    start: first,
    startingBalance: 0,
    streams,
    postponements,
    taxes: taxesInUse(uses, setups),
    spending,
    investing: investing ? [investing] : [],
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
