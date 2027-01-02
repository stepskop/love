import type { Portfolio } from '@love/connections';
import {
  addMonths, averageMonth, firstKnown, investingOf, PlanError, SETTINGS_ID, spendingPlan, taxesInUse,
  type AutoInvest, type AverageMonth, type Correction, type IncomeStream, type Month, type Plan, type PlanStart, type Postponement, type Savings, type SetupUse, type SpendingItem, type SpendingPlan, type Stored, type TaxSetup,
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
  /** What the person had, missing until it is filled in. */
  start?: PlanStart;
  /** Missing when there are none. */
  corrections?: Correction[];
  autoInvest?: AutoInvest;
  /** Missing when there are none. */
  savings?: Savings[];
  /** Not saved here, they come with the portfolio. See `withRate`. */
  rates?: Plan['rates'];
  /** From a newer version of the app, so this one can't count it. */
  unreadable: { spending: Unreadable[]; setups: Unreadable[] };
}

export async function readPlan(store: Store): Promise<PlanData> {
  const [streams, items, spending, setups, settings, postponements, corrections, savings, moves, plans] = await Promise.all([
    store.list('income_stream'),
    store.list('income_item'),
    store.list('spending_item'),
    store.list('tax_setup'),
    store.list('settings'),
    store.list('postponement'),
    store.list('correction'),
    store.list('savings'),
    store.list('savings_move'),
    store.list('savings_plan'),
  ]);
  return toPlanData(toStreams(streams, items), spending, setups, settings, postponements, corrections, toSavings(savings, moves, plans));
}

export function toPlanData(
  streams: IncomeStream[],
  spending: Stored<'spending_item'>[],
  setups: Stored<'tax_setup'>[],
  settings: Stored<'settings'>[],
  postponements: Stored<'postponement'>[],
  savedCorrections: Stored<'correction'>[] = [],
  savings: Savings[] = [],
): PlanData {
  const { taxSetups = [], start, autoInvest } = settings.find(({ id }) => id === SETTINGS_ID) ?? {};
  const corrections = toCorrections(savedCorrections);
  return {
    streams,
    spending: spending.flatMap((one) => wholeSpending(one) ?? []),
    setups: setups.flatMap((one) => wholeSetup(one) ?? []),
    uses: taxSetups,
    ...(start && { start }),
    ...(corrections.length > 0 && { corrections }),
    ...(autoInvest && { autoInvest }),
    ...(savings.length > 0 && { savings }),
    postponements: onePerMonth(postponements.flatMap((one) => wholePostponement(one) ?? [])),
    unreadable: { spending: named(spending.filter((one) => !wholeSpending(one))), setups: named(setups.filter((one) => !wholeSetup(one))) },
  };
}

const named = (all: { id: string; name: string | undefined }[]) => all.map(({ id, name = '' }) => ({ id, name }));

/** Everything is saved together, so a value is only missing when it is from a newer version. */
function wholeSpending({ id, name, group, currency, amount, schedule, oneTime = false }: Stored<'spending_item'>): SpendingItem | undefined {
  if (name === undefined || group === undefined || !amount || !schedule || currency !== CURRENCY) return undefined;
  return { id, name, group, currency, amount, schedule, oneTime };
}

function wholeSetup({ id, name, currency, taxes }: Stored<'tax_setup'>): TaxSetup | undefined {
  if (name === undefined || !taxes || currency !== CURRENCY) return undefined;
  return { id, name, currency, ...taxes };
}

function wholePostponement({ id, itemId, month, part, to }: Stored<'postponement'>): SavedPostponement | undefined {
  if (itemId === undefined || month === undefined || part === undefined || to === undefined || to <= month) return undefined;
  return { id, itemId, month, part, to };
}

export const toCorrections = (all: Stored<'correction'>[]): Correction[] => all.flatMap(({ month, amount }) => (month !== undefined && amount ? { month, amount } : []));

/** In the order in which they were added. Something in another currency is from a newer version, so this one can't count it. */
export function toSavings(all: Stored<'savings'>[], moves: Stored<'savings_move'>[], plans: Stored<'savings_plan'>[]): Savings[] {
  return all.flatMap(({ id, name, currency, opening = 0, goal = 0 }) => {
    if (name === undefined || currency !== CURRENCY) return [];
    return {
      id,
      name,
      currency,
      opening,
      goal,
      moves: moves.flatMap(({ id: moveId, savingsId, month, minor, fromFreeMoney }) => (savingsId === id && month !== undefined && minor !== undefined && fromFreeMoney !== undefined ? { id: moveId, month, minor, fromFreeMoney } : [])),
      plans: plans.flatMap(({ id: planId, savingsId, amount, schedule, until = 0 }) => (savingsId === id && amount && schedule ? { id: planId, amount, schedule, until } : [])),
    };
  });
}

/** Two devices can postpone the same payment while they are offline. Only the later one counts, or parts would be moved twice. */
const onePerMonth = (all: SavedPostponement[]) => [...new Map(all.map((one) => [`${one.itemId} ${one.month}`, one])).values()];

/** Adds the exchange rate that came with the portfolio. */
export const withRate = (data: PlanData, portfolio: Pick<Portfolio, 'rate'> | undefined): PlanData =>
  portfolio?.rate ? { ...data, rates: { [portfolio.rate.currency]: portfolio.rate.perUnit } } : data;

/** Whether investing can be taken off free money, or is still waiting for an exchange rate. */
export const canCount = ({ autoInvest, rates = {} }: Pick<PlanData, 'autoInvest' | 'rates'>) =>
  autoInvest !== undefined && (autoInvest.currency === CURRENCY || rates[autoInvest.currency] !== undefined);

/** Without anything known, free money is 0 at the beginning of the planned year. */
function haveIn({ start, corrections }: Pick<PlanData, 'start' | 'corrections'>, year: number): PlanStart | undefined {
  return start ?? (firstKnown({ corrections }) === undefined ? { month: `${year}-01`, minor: 0 } : undefined);
}

/** The first month with free money that is known. Months before it are counted back from it. */
export const knownFrom = (data: Pick<PlanData, 'start' | 'corrections'>, year: number): Month =>
  firstKnown({ have: haveIn(data, year), corrections: data.corrections })!;

/** The first month that can have investing. Without a first month of its own, an invest plan starts where free money does. */
export function investingFrom(data: Pick<PlanData, 'start' | 'corrections'>, auto: Pick<AutoInvest, 'from'> | undefined, year: number): Month {
  return [`${year}-01`, addMonths(knownFrom(data, year), 1), ...(auto?.from !== undefined ? [auto.from] : [])].sort()[0]!;
}

/** Everything but what the person has. Throws a PlanError when the setup in use is missing. */
export function toPlan(data: Omit<PlanData, 'unreadable'>, year: number): Plan {
  const { streams, spending, setups, uses, postponements, autoInvest, savings = [], rates = {} } = data;
  const first = `${year}-01`;
  const investing = autoInvest && canCount({ autoInvest, rates }) ? investingOf(autoInvest, investingFrom(data, autoInvest, year)) : [];
  return {
    currency: CURRENCY,
    rates,
    start: first,
    streams,
    postponements,
    taxes: taxesInUse(uses, setups),
    spending,
    investing,
    savings,
  };
}

/** The plan with what the person has and their corrections, with results from `from`. Months before anything known are counted back from it. */
export const toFullPlan = (data: Omit<PlanData, 'unreadable'>, year: number, from: Month): Plan => ({
  ...toPlan(data, year),
  start: from,
  have: haveIn(data, year),
  corrections: data.corrections,
});

/** What the person typed can be impossible to calculate. The message says what to fix. */
export function attempt<T>(calculate: () => T): { result: T; problem?: undefined } | { result?: undefined; problem: string } {
  try {
    return { result: calculate() };
  } catch (error) {
    if (error instanceof PlanError) return { problem: `${error.message}.` };
    throw error;
  }
}

/** With a problem in the taxes, expenses are still right, but `income` and `free` are before tax. */
export function averageOf(data: Omit<PlanData, 'unreadable'>, year: number): AverageMonth & { problem?: string } {
  const { result, problem } = attempt(() => averageMonth(toPlan(data, year), year));
  return result ?? { ...averageMonth(toPlan({ ...data, uses: [] }, year), year), problem };
}

/** The month that Expenses starts with: the current one, or the first one of the planned year. */
export const firstPlanned = (year: number, now: Month): Month => (now > `${year}-01` ? now : `${year}-01`);

/** What the regular expenses cost a month, as they are planned in `month`. */
export const plannedIn = ({ spending, rates = {} }: Pick<PlanData, 'spending' | 'rates'>, month: Month): SpendingPlan => spendingPlan({ currency: CURRENCY, rates, spending }, month);
