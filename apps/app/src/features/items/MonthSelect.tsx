import { monthsBetween, type Month } from '@love/core';

import { Select, type Option } from '../../ui';
import { monthName } from './items';

/** Enough to add what happened before. */
export const YEARS_BACK = 10;
/** For something that ends, which can be after years. */
export const YEARS_AHEAD = 10;

interface MonthSelectProps<T> {
  label: string;
  value: T;
  /** The planned year. The list also has the next one, and the ones before, for what already happened. */
  year: number;
  /** How many years after the planned one the list has. */
  ahead?: number;
  /** For no month at all. */
  none?: string;
  hint?: string;
  error?: string;
  onChange(value: T): void;
}

/** The months to choose from. The one that is saved is always there. */
export function monthOptions<T extends Month | ''>(value: T, year: number, ahead = 1): Option<T>[] {
  const months = new Set([...monthsBetween(`${year - YEARS_BACK}-01`, `${year + ahead}-12`), ...(value ? [value as Month] : [])]);
  return [...months].sort().map((month) => ({ value: month as T, label: monthName(month) }));
}

export function MonthSelect<T extends Month | ''>({ label, value, year, ahead, none, hint, error, onChange }: MonthSelectProps<T>) {
  const options = monthOptions(value, year, ahead);
  return <Select label={label} value={value} options={none === undefined ? options : [{ value: '' as T, label: none }, ...options]} onChange={onChange} hint={hint} error={error} />;
}
