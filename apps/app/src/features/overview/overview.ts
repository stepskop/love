import {
  addMonths, calculatePlan, comingUp, groupByYear, incomePayments, lowestPoint, yearOf,
  type ComingUp, type IsoDate, type Month, type Plan, type PlanPeriod, type PlanStart, type SpendingItem,
} from '@love/core';

import { inThousands, monthName, nameOf } from '../items/items';
import { attempt, toPlan, type PlanData } from '../plan/plan';
import { yearOfTaxes, type YearOfTaxes } from '../taxes/taxes';

type Data = Omit<PlanData, 'unreadable'>;

export type RangeName = '6' | 'year' | '3' | '5' | '10' | 'custom';
/** Both included. */
export interface Span {
  from: Month;
  to: Month;
}

/** Longer ranges are shown by year. */
const MOST_MONTHS = 18;

/** Without anything filled in, free money starts from nothing in January. */
export const startOf = ({ start }: Pick<Data, 'start'>, year: number): PlanStart => start ?? { month: `${year}-01`, minor: 0 };

/** Years start in January of the planned one, and 6 months start now. */
export function spanOf(range: Exclude<RangeName, 'custom'>, year: number, now: Month): Span {
  const first = `${year}-01`;
  if (range === '6') {
    const from = now > first ? now : first;
    return { from, to: addMonths(from, 5) };
  }
  return { from: first, to: `${year + (range === 'year' ? 1 : Number(range)) - 1}-12` };
}

export interface Overview {
  /** Months, or years in a long range. */
  periods: PlanPeriod[];
  byYear: boolean;
  /** Always a month, because a year can have a lower point than its end. */
  lowest: PlanPeriod | undefined;
  /** The first month that ends below zero. */
  runsOut: Month | undefined;
  /** Money that was postponed from this range, and the month it goes to if that is the same for all. */
  postponedTo: Month | undefined;
  taxes: YearOfTaxes;
  comingUp: ComingUp[];
  /** Why taxes aren't counted. */
  problem?: string;
}

export function overviewOf(data: Data, { from, to }: Span, year: number, today: IsoDate): Overview {
  const start = startOf(data, year);
  const planFor = (one: Data): Plan => ({ ...toPlan(one, year), start: start.month, startingBalance: start.minor });
  const calculate = (one: Data): Overview => {
    const plan = planFor(one);
    const months = to < start.month ? [] : calculatePlan(plan, to).months.filter(({ period }) => period >= from);
    const byYear = months.length > MOST_MONTHS;
    const moved = new Set(
      incomePayments(plan.streams, plan.postponements, from, to).flatMap(({ plannedFor, paidIn }) => (plannedFor === paidIn ? [] : paidIn)),
    );
    return {
      periods: byYear ? groupByYear(months) : months,
      byYear,
      lowest: lowestPoint(months),
      runsOut: months.find(({ freeMoney }) => freeMoney < 0)?.period,
      postponedTo: moved.size === 1 ? [...moved][0] : undefined,
      taxes: yearOfTaxes(one, year),
      comingUp: comingUp(plan, today, 3),
    };
  };
  const { result, problem } = attempt(() => calculate(data));
  return result ?? { ...calculate({ ...data, uses: [] }), problem };
}

/** The one that was picked, else the current one, else the first. */
export function chosenPeriod(periods: readonly PlanPeriod[], picked: string | undefined, now: Month): PlanPeriod | undefined {
  return periods.find(({ period }) => period === picked) ?? periods.find(({ period }) => now.startsWith(period)) ?? periods[0];
}

const isYear = (period: string) => period.length === 4;

/** "January", "January 2028" outside the planned year, or "2028" */
export function periodName(period: string, year: number): string {
  if (isYear(period)) return period;
  return yearOf(period) === year ? nameOf(period) : monthName(period);
}

/** Under a column of the chart: "72", "−3" or "1 394" */
export const inWholeThousands = (minor: number) => inThousands(Math.round(minor / 100_000) * 100_000).replace(/\B(?=(\d{3})+$)/g, '\u00a0');

/** One-time spending of a month or a year, the earliest first. */
export function onceIn(spending: readonly SpendingItem[], period: string, first: Month): (SpendingItem & { month: Month })[] {
  return spending
    .flatMap((item) => (item.schedule.kind === 'once' && item.schedule.month.startsWith(period) && item.schedule.month >= first ? { ...item, month: item.schedule.month } : []))
    .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));
}
