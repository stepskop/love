/** A month, such as "2027-01". Months sort as text. */
export type Month = string;
/** A day, such as "2027-01-20". */
export type IsoDate = string;

export const isDate = (value: unknown): value is IsoDate => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(value);
  // 30 February would be a day in March.
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export const isMonth = (value: unknown): value is Month => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

const two = (value: number) => String(value).padStart(2, '0');

/** Months since year 0, to count with. */
export function monthNumber(month: Month): number {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!match) throw new Error(`Not a month: ${month}`);
  return Number(match[1]) * 12 + Number(match[2]) - 1;
}

export function monthFrom(number: number): Month {
  return `${String(Math.floor(number / 12)).padStart(4, '0')}-${two((number % 12) + 1)}`;
}

export function addMonths(month: Month, count: number): Month {
  return monthFrom(monthNumber(month) + count);
}

/** Every month from one to the other, both included. */
export function monthsBetween(from: Month, to: Month): Month[] {
  const first = monthNumber(from);
  return Array.from({ length: Math.max(0, monthNumber(to) - first + 1) }, (_, i) => monthFrom(first + i));
}

export function yearOf(month: Month): number {
  return Number(month.slice(0, 4));
}

/** A day in a month. Day 31 becomes the last day of a shorter month. */
export function dayIn(month: Month, day: number): IsoDate {
  const number = monthNumber(month);
  const last = new Date(Date.UTC(Math.floor(number / 12), (number % 12) + 1, 0)).getUTCDate();
  return `${month}-${two(Math.min(day, last))}`;
}

/** When something happens. A month is the smallest unit, so there is no day. */
export type Schedule =
  /** Every `every` months: 1 is monthly, 3 quarterly, 12 yearly. `to` is included, and without it there is no end. */
  | { kind: 'repeat'; every: number; from: Month; to?: Month }
  /** Every year in the same months, which are numbers from 1 to 12. `to` works as above. */
  | { kind: 'months'; months: number[]; from: Month; to?: Month }
  | { kind: 'once'; month: Month };

export function happensIn(schedule: Schedule, month: Month): boolean {
  if (schedule.kind === 'once') return schedule.month === month;
  if (schedule.kind === 'months') {
    return month >= schedule.from && (schedule.to === undefined || month <= schedule.to) && schedule.months.includes(Number(month.slice(5)));
  }
  if (!Number.isInteger(schedule.every) || schedule.every < 1) throw new Error(`Not a number of months: ${schedule.every}`);
  const since = monthNumber(month) - monthNumber(schedule.from);
  return since >= 0 && since % schedule.every === 0 && (schedule.to === undefined || month <= schedule.to);
}

/**
 * How many times a year it happens, as it is planned in `month`. 0 when it ended before, starts later, or happens once.
 * Something yearly counts for the whole year before its first time too, because that is the time to save for it.
 */
export function timesAYear(schedule: Schedule, month: Month): number {
  if (schedule.kind === 'once') return 0;
  const { from, to } = schedule;
  const early = schedule.kind === 'repeat' ? schedule.every - 1 : 0;
  if (from > addMonths(month, early) || (to !== undefined && month > to)) return 0;
  return schedule.kind === 'repeat' ? 12 / schedule.every : new Set(schedule.months).size;
}

/** The year to plan. In December that is the next one, because there is little left to plan in this one. */
export function planYear(today: IsoDate): number {
  return yearOf(addMonths(today.slice(0, 7), 1));
}
