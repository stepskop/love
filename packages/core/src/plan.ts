import { roundHalfAway } from './formula';
import { amountIn, incomePayments, type ChangingAmount, type IncomePayment, type IncomeStream, type Postponement } from './income';
import type { Money } from './money';
import { addMonths, happensIn, monthsBetween, yearOf, type IsoDate, type Month, type Schedule } from './months';
import { PlanError } from './problem';
import { savingsMonths, type Savings } from './savings';
import { calculateTaxes, NO_TAXES, type SetupUse, type TaxEntry, type TaxSetup } from './taxes';

export interface SpendingItem {
  id: string;
  name: string;
  /** Home, Everyday, Extras */
  group: string;
  currency: string;
  /** Positive. */
  amount: ChangingAmount;
  schedule: Schedule;
  /** Repeats, but only until a month, and still counts as one-time. One that is paid once doesn't need it. */
  oneTime?: boolean;
}

/**
 * Regular expenses go on without an end. One-time ones are paid once, or repeat until a month.
 * The end alone can't tell, because a regular one can end too, such as a cancelled subscription.
 */
export const isOneTime = ({ oneTime, schedule }: Pick<SpendingItem, 'oneTime' | 'schedule'>): boolean => schedule.kind === 'once' || oneTime === true;

export interface Investing {
  id: string;
  name: string;
  /** What is invested each time. */
  amount: Money;
  schedule: Schedule;
}

/** Which taxes are paid, from when, and for which income. */
export interface TaxesInUse {
  setup: TaxSetup;
  /** Income that no setup covers isn't taxed. */
  streams: 'all' | string[];
  from: Month;
  /** Included. New rates in a new year are a new setup, and the old one ends in December. */
  to?: Month;
}

/** Which setup applies when, for all income. Throws when one of them isn't there. */
export function taxesInUse(uses: readonly SetupUse[], setups: readonly TaxSetup[]): TaxesInUse[] {
  const sorted = [...uses].sort((a, b) => (a.from < b.from ? -1 : 1));
  return sorted.flatMap(({ from, setupId }, i) => {
    if (setupId === NO_TAXES) return [];
    const setup = setups.find(({ id }) => id === setupId);
    if (!setup) throw new PlanError(setupId, 'Taxes', 'What you use now is missing. Choose how you’re taxed again');
    const next = sorted[i + 1];
    return [{ setup, streams: 'all' as const, from, ...(next && { to: addMonths(next.from, -1) }) }];
  });
}

/** What someone has at the beginning of a month, which is the end of the one before. */
export interface PlanStart {
  month: Month;
  /** Negative for a debt. */
  minor: number;
}

/**
 * What really happened in a month, when it isn't what the plan says. `set` is the free money at the end
 * of the month. `by` is added to the plan: negative when more was spent.
 */
export type CorrectionAmount = { set: number } | { by: number };

export interface Correction {
  month: Month;
  amount: CorrectionAmount;
}

/** Everything the calculations need. */
export interface Plan {
  /** The main currency. Results are in it. */
  currency: string;
  /** How much one unit of another currency costs in the main one, such as { EUR: 24.5 }. */
  rates: Record<string, number>;
  /** The first month of the results. */
  start: Month;
  /** Without it, and without a correction that sets free money, free money is 0 before `start`. */
  have?: PlanStart;
  /** At most one for each month. They change free money, never taxes. */
  corrections?: readonly Correction[];
  streams: IncomeStream[];
  postponements: Postponement[];
  taxes: TaxesInUse[];
  spending: SpendingItem[];
  investing: Investing[];
  /** Their own money, next to free money. What is put in is taken off it, and what is taken out comes back. */
  savings?: readonly Savings[];
}

/** A month or a year of the plan. All amounts are in the smallest unit of the plan's currency. */
export interface PlanPeriod {
  /** "2027-01" or "2027" */
  period: string;
  /** What is paid in this period, together with invoiceOnly. Like all amounts here, by the month the money arrives. */
  invoiced: number;
  invoiceOnly: number;
  /** Taxes that the employer takes before the money arrives. */
  withheld: number;
  /** invoiced − invoiceOnly − withheld */
  toBank: number;
  /** Taxes you pay yourself, by the date they are due. */
  taxes: number;
  regularSpending: number;
  oneTimeSpending: number;
  investing: number;
  /** Put into savings. Negative when more is taken out. */
  savings: number;
  /** What the corrections add to the plan, or take from it. */
  correction: number;
  /** toBank − taxes − regularSpending − oneTimeSpending − investing − savings + correction */
  added: number;
  /** At the end of the month or year. */
  freeMoney: number;
  /** Was planned for this month or year and moved to a later month. Not part of the other amounts. */
  postponed: number;
}

export interface PlanResult {
  currency: string;
  months: PlanPeriod[];
  /** Taxes due in these months, by date. */
  taxes: TaxEntry[];
}

function convert(plan: Pick<Plan, 'currency' | 'rates'>, { minor, currency }: Money, to: string): number {
  if (currency === to) return minor;
  const rate = (name: string) => {
    if (name === plan.currency) return 1;
    const value = Object.prototype.hasOwnProperty.call(plan.rates, name) ? plan.rates[name] : undefined;
    if (value === undefined || !(value > 0)) throw new Error(`Add an exchange rate for ${name}`);
    return value;
  };
  return roundHalfAway((minor * rate(currency)) / rate(to));
}

const covers = (use: TaxesInUse, payment: IncomePayment) => use.streams === 'all' || use.streams.includes(payment.streamId);
const inUse = (use: TaxesInUse, month: Month) => month >= use.from && (use.to === undefined || month <= use.to);

function taxesFor(plan: Plan, use: TaxesInUse, year: number, payments: readonly IncomePayment[]): TaxEntry[] {
  const income = monthsBetween(`${year}-01`, `${year}-12`).map((month) => {
    if (!inUse(use, month)) return undefined;
    return payments
      .filter((payment) => payment.paidIn === month && covers(use, payment))
      .reduce((sum, payment) => sum + convert(plan, payment.amount, use.setup.currency), 0);
  });
  return calculateTaxes(use.setup, year, income);
}

/** Every payment that matters for `year` and the years before it, back to the year before the plan starts. */
function paymentsUntil(plan: Plan, year: number): IncomePayment[] {
  // The year before is needed for its yearly taxes, which are paid in the first year of the plan.
  return incomePayments(plan.streams, plan.postponements, `${yearOf(plan.start) - 1}-01`, `${year}-12`);
}

/** What an item costs in a month, in the plan's currency. */
function spentIn(plan: Pick<Plan, 'currency' | 'rates'>, { schedule, amount, currency }: SpendingItem, month: Month): number {
  return happensIn(schedule, month) ? convert(plan, { minor: amountIn(amount, month), currency }, plan.currency) : 0;
}

/** Free money that is known at the end of a month. What is set in a month counts more than what someone had after it. */
function knownEnds({ have, corrections = [] }: Pick<Plan, 'have' | 'corrections'>): Map<Month, number> {
  const ends = new Map<Month, number>(have && [[addMonths(have.month, -1), have.minor]]);
  for (const { month, amount } of corrections) if ('set' in amount) ends.set(month, amount.set);
  return ends;
}

/** The first month with a known end. Months before it are counted back from it. */
export const firstKnown = (plan: Pick<Plan, 'have' | 'corrections'>): Month | undefined => [...knownEnds(plan).keys()].sort()[0];

/**
 * Free money at the end of each month. Later months count from a known end, and earlier ones are counted back
 * from the first one. So a correction in a month that is counted back changes the months before it.
 */
function addFreeMoney(plan: Plan, months: PlanPeriod[]): void {
  const ends = knownEnds(plan);
  const by = new Map(plan.corrections?.map(({ month, amount }) => [month, 'by' in amount ? amount.by : 0]));
  const known = months.findIndex(({ period }) => ends.has(period));
  for (const month of months.slice(0, known + 1)) {
    month.correction = by.get(month.period) ?? 0;
    month.added += month.correction;
  }
  let freeMoney = 0;
  if (known >= 0) {
    freeMoney = ends.get(months[known]!.period)!;
    for (const month of months.slice(0, known + 1).reverse()) {
      month.freeMoney = freeMoney;
      freeMoney -= month.added;
    }
    freeMoney = months[known]!.freeMoney;
  }
  for (const month of months.slice(known + 1)) {
    const planned = freeMoney + month.added;
    freeMoney = ends.get(month.period) ?? planned + (by.get(month.period) ?? 0);
    month.correction = freeMoney - planned;
    month.added += month.correction;
    month.freeMoney = freeMoney;
  }
}

/** Works out every month from the start of the plan to `to`. */
export function calculatePlan(plan: Plan, to: Month): PlanResult {
  // Free money also depends on what is known before the start, or after the end.
  const known = [...knownEnds(plan).keys()].sort();
  const first = known[0] !== undefined && known[0] < plan.start ? known[0] : plan.start;
  const last = known[0] !== undefined && known[0] > to ? known[0] : to;
  const { currency, months, taxes } = calculateMonths({ ...plan, start: first }, last);
  const shown = (month: Month) => month >= plan.start && month <= to;
  return { currency, months: months.filter(({ period }) => shown(period)), taxes: taxes.filter(({ dueOn }) => shown(dueOn.slice(0, 7))) };
}

function calculateMonths(plan: Plan, to: Month): PlanResult {
  const months = new Map<Month, PlanPeriod>();
  for (const month of monthsBetween(plan.start, to)) months.set(month, emptyPeriod(month));

  // Whole years, because a tax can depend on the whole year's income.
  const payments = paymentsUntil(plan, yearOf(to));
  for (const payment of payments) {
    const minor = convert(plan, payment.amount, plan.currency);
    const paid = months.get(payment.paidIn);
    if (paid) {
      paid.invoiced += minor;
      if (!payment.reachesBank) paid.invoiceOnly += minor;
    }
    const planned = months.get(payment.plannedFor);
    if (planned && payment.paidIn !== payment.plannedFor) planned.postponed += minor;
  }

  const taxes: TaxEntry[] = [];
  for (let year = yearOf(plan.start) - 1; year <= yearOf(to); year++) {
    for (const use of plan.taxes) {
      for (const entry of taxesFor(plan, use, year, payments)) {
        const month = months.get(entry.dueOn.slice(0, 7));
        if (!month) continue;
        taxes.push(entry);
        month[entry.collected === 'before_payout' ? 'withheld' : 'taxes'] += convert(plan, entry.amount, plan.currency);
      }
    }
  }
  taxes.sort((a, b) => (a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : 0));

  const investing = plan.investing.map((item) => ({ schedule: item.schedule, minor: convert(plan, item.amount, plan.currency) }));

  for (const { currency, ...one } of plan.savings ?? []) {
    for (const { month, put } of savingsMonths(one, to)) {
      const result = months.get(month);
      if (result && put !== 0) result.savings += convert(plan, { minor: put, currency }, plan.currency);
    }
  }

  for (const [month, result] of months) {
    for (const item of plan.spending) result[isOneTime(item) ? 'oneTimeSpending' : 'regularSpending'] += spentIn(plan, item, month);
    for (const { schedule, minor } of investing) if (happensIn(schedule, month)) result.investing += minor;
    result.toBank = result.invoiced - result.invoiceOnly - result.withheld;
    result.added = result.toBank - result.taxes - result.regularSpending - result.oneTimeSpending - result.investing - result.savings;
  }
  addFreeMoney(plan, [...months.values()]);
  return { currency: plan.currency, months: [...months.values()], taxes };
}

function emptyPeriod(period: string): PlanPeriod {
  return {
    period,
    invoiced: 0,
    invoiceOnly: 0,
    withheld: 0,
    toBank: 0,
    taxes: 0,
    regularSpending: 0,
    oneTimeSpending: 0,
    investing: 0,
    savings: 0,
    correction: 0,
    added: 0,
    freeMoney: 0,
    postponed: 0,
  };
}

/** Adds months up to years, for ranges of 19 months or more. Postponed amounts are added up month by month. */
export function groupByYear(months: readonly PlanPeriod[]): PlanPeriod[] {
  const years = new Map<string, PlanPeriod>();
  for (const month of months) {
    const name = month.period.slice(0, 4);
    const year = years.get(name) ?? emptyPeriod(name);
    years.set(name, year);
    for (const key of Object.keys(month) as (keyof PlanPeriod)[]) {
      if (key !== 'period' && key !== 'freeMoney') year[key] += month[key];
    }
    year.freeMoney = month.freeMoney;
  }
  return [...years.values()];
}

/** The month with the least free money. The first one, when there are more. */
export function lowestPoint(months: readonly PlanPeriod[]): PlanPeriod | undefined {
  return months.reduce<PlanPeriod | undefined>((low, month) => (low && low.freeMoney <= month.freeMoney ? low : month), undefined);
}

export type PlanWarning = 'below_zero' | 'more_out_than_in';

export function warningsFor({ freeMoney, added }: PlanPeriod): PlanWarning[] {
  const warnings: PlanWarning[] = [];
  if (freeMoney < 0) warnings.push('below_zero');
  if (added < 0) warnings.push('more_out_than_in');
  return warnings;
}

/** What is paid in a month. All amounts are in the smallest unit of the plan's currency. */
export interface SpendingMonth {
  month: Month;
  regular: number;
  oneTime: number;
}

/** What is paid in every month of a year. */
export function spendingByMonth(plan: Pick<Plan, 'currency' | 'rates' | 'spending'>, year: number): SpendingMonth[] {
  return monthsBetween(`${year}-01`, `${year}-12`).map((month) => {
    const paid = (oneTime: boolean) => plan.spending.reduce((total, item) => total + (isOneTime(item) === oneTime ? spentIn(plan, item, month) : 0), 0);
    return { month, regular: paid(false), oneTime: paid(true) };
  });
}

/** What part of all expenses in a year each group has, from 0 to 1. One-time ones are together, whatever their group. */
export function spendingShares(plan: Pick<Plan, 'currency' | 'rates' | 'spending'>, year: number): { groups: Map<string, number>; oneTime: number } {
  const months = monthsBetween(`${year}-01`, `${year}-12`);
  const groups = new Map<string, number>();
  let [oneTime, all] = [0, 0];
  for (const item of plan.spending) {
    const paid = months.reduce((total, month) => total + spentIn(plan, item, month), 0);
    all += paid;
    if (isOneTime(item)) oneTime += paid;
    else groups.set(item.group, (groups.get(item.group) ?? 0) + paid);
  }
  const share = (paid: number) => (all > 0 ? paid / all : 0);
  return { groups: new Map([...groups].map(([name, paid]) => [name, share(paid)])), oneTime: share(oneTime) };
}

/** What regular expenses cost a month, as they are planned in one month. */
export interface SpendingPlan {
  perMonth: number;
  /** In the order of the plan. */
  groups: { name: string; perMonth: number }[];
}

/**
 * What the regular expenses of `month` cost a month on average, whether or not they are paid in it: a
 * yearly one counts as a twelfth. Without the ones that ended before, or that start later. Something
 * yearly counts for the whole year before its first payment too, because that is the time to save for it.
 */
export function spendingPlan(plan: Pick<Plan, 'currency' | 'rates' | 'spending'>, month: Month): SpendingPlan {
  const groups = new Map<string, number>();
  let all = 0;
  for (const { schedule, oneTime, amount, currency, group } of plan.spending) {
    if (schedule.kind === 'once' || isOneTime({ schedule, oneTime })) continue;
    const { from, to } = schedule;
    const early = schedule.kind === 'repeat' ? schedule.every - 1 : 0;
    const on = from <= addMonths(month, early) && (to === undefined || month <= to);
    const perYear = schedule.kind === 'repeat' ? 12 / schedule.every : new Set(schedule.months).size;
    const perMonth = on ? (convert(plan, { minor: amountIn(amount, from > month ? from : month), currency }, plan.currency) * perYear) / 12 : 0;
    groups.set(group, (groups.get(group) ?? 0) + perMonth);
    all += perMonth;
  }
  return { perMonth: roundHalfAway(all), groups: [...groups].map(([name, perMonth]) => ({ name, perMonth: roundHalfAway(perMonth) })) };
}

/** One month of a year on average: the year divided by 12. All amounts are in the smallest unit of the plan's currency. */
export interface AverageMonth {
  /** What reaches the bank, without all taxes for the year, also those paid in the next one. */
  income: number;
  regular: number;
  oneTime: number;
  /** To invest or save: income − regular − oneTime */
  free: number;
}

export function averageMonth(plan: Plan, year: number): AverageMonth {
  // What someone has doesn't matter here.
  const thisYear: Plan = { ...plan, start: `${year}-01`, have: undefined, corrections: [] };
  const { months } = calculatePlan(thisYear, `${year}-12`);
  const payments = paymentsUntil(thisYear, year);
  const taxes = plan.taxes.flatMap((use) => taxesFor(plan, use, year, payments)).reduce((total, { amount }) => total + convert(plan, amount, plan.currency), 0);
  const sum = (amount: (month: PlanPeriod) => number) => months.reduce((total, month) => total + amount(month), 0);
  const average = (total: number) => roundHalfAway(total / months.length);
  const income = sum((month) => month.invoiced - month.invoiceOnly) - taxes;
  const regular = sum((month) => month.regularSpending);
  const oneTime = sum((month) => month.oneTimeSpending);
  return { income: average(income), regular: average(regular), oneTime: average(oneTime), free: average(income - regular - oneTime) };
}

/** One tax year with one setup. Amounts are in the smallest unit of the setup's currency. */
export interface TaxYear {
  currency: string;
  /** Income paid in the year. This is what counts towards the limit. */
  income: number;
  /** Planned for this year and postponed to a later one. */
  postponed: number;
  /** All taxes for the year, also those paid in the next one. */
  taxes: number;
  /** The same taxes one by one. */
  entries: TaxEntry[];
  /** Taxes divided by income. 0.078 is 7.8%. */
  shareOfIncome: number;
  /** What reaches the bank in the year without its taxes. */
  kept: number;
  /** The same, divided by the months in which the setup is used. */
  keptPerMonth: number;
  limit?: number;
  /** Negative when income is over the limit. */
  leftToLimit?: number;
}

/** For the yearly limit, and to compare setups: call it with each of them. */
export function calculateTaxYear(plan: Plan, year: number, use: TaxesInUse): TaxYear {
  const { currency, yearlyIncomeLimit: limit } = use.setup;
  const payments = paymentsUntil(plan, year);
  let income = 0;
  let postponed = 0;
  let toBank = 0;
  for (const payment of payments) {
    if (!covers(use, payment)) continue;
    const minor = convert(plan, payment.amount, currency);
    if (yearOf(payment.paidIn) === year && inUse(use, payment.paidIn)) {
      income += minor;
      if (payment.reachesBank) toBank += minor;
    } else if (yearOf(payment.plannedFor) === year && yearOf(payment.paidIn) > year && inUse(use, payment.plannedFor)) {
      postponed += minor;
    }
  }
  const entries = taxesFor(plan, use, year, payments);
  const taxes = entries.reduce((sum, entry) => sum + entry.amount.minor, 0);
  const months = monthsBetween(`${year}-01`, `${year}-12`).filter((month) => inUse(use, month)).length;
  return {
    currency,
    income,
    postponed,
    taxes,
    entries,
    shareOfIncome: income > 0 ? taxes / income : 0,
    kept: toBank - taxes,
    keptPerMonth: months > 0 ? roundHalfAway((toBank - taxes) / months) : 0,
    ...(limit === undefined ? {} : { limit, leftToLimit: limit - income }),
  };
}

/** Money that arrives or a tax to pay. */
export type ComingUp =
  /** From one stream in one month. There is no day, because the plan doesn't know it. */
  | { kind: 'income'; month: Month; /** Missing when it is from several streams. */ streamId?: string; minor: number }
  | { kind: 'tax'; dueOn: IsoDate; setupId: string; name: string; minor: number };

/** The first `count` things from today on, in the plan's currency. What arrives in a month is before its taxes. */
export function comingUp(plan: Plan, today: IsoDate, count: number): ComingUp[] {
  const now = today.slice(0, 7);
  const last = addMonths(now, 12);
  const { months, taxes } = calculatePlan({ ...plan, start: now, have: undefined, corrections: [] }, last);
  const payments = paymentsUntil({ ...plan, start: now }, yearOf(last)).filter(({ reachesBank }) => reachesBank);
  return months
    .flatMap(({ period: month, withheld, toBank }): ComingUp[] => {
      const byStream = new Map<string, number>();
      for (const { streamId, paidIn, amount } of payments) {
        if (paidIn === month) byStream.set(streamId, (byStream.get(streamId) ?? 0) + convert(plan, amount, plan.currency));
      }
      // What an employer takes is known for the whole month, not for each stream.
      const [only, ...others] = byStream.keys();
      const income: ComingUp[] =
        withheld === 0
          ? [...byStream].map(([streamId, minor]) => ({ kind: 'income', month, streamId, minor }))
          : [{ kind: 'income', month, ...(others.length === 0 && only !== undefined && { streamId: only }), minor: toBank }];
      const due = taxes.filter(({ dueOn, collected }) => collected === 'by_you' && dueOn.startsWith(month) && dueOn >= today);
      return [...income, ...due.map(({ dueOn, setupId, name, amount }): ComingUp => ({ kind: 'tax', dueOn, setupId, name, minor: -convert(plan, amount, plan.currency) }))];
    })
    .filter(({ minor }) => minor !== 0)
    .slice(0, count);
}
