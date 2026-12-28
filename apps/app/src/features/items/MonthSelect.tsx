import type { Month } from '@love/core';

import { Select } from '../../ui';
import { monthName, monthsOf } from './items';

interface MonthSelectProps<T> {
  label: string;
  value: T;
  /** The planned year. The list also has the one before and the next. */
  year: number;
  /** For no month at all. */
  none?: string;
  hint?: string;
  error?: string;
  onChange(value: T): void;
}

export function MonthSelect<T extends Month | ''>({ label, value, year, none, hint, error, onChange }: MonthSelectProps<T>) {
  const months = new Set([...monthsOf(year - 1), ...monthsOf(year), ...monthsOf(year + 1), ...(value ? [value as Month] : [])]);
  const options = [...months].sort().map((month) => ({ value: month as T, label: monthName(month) }));
  return <Select label={label} value={value} options={none === undefined ? options : [{ value: '' as T, label: none }, ...options]} onChange={onChange} hint={hint} error={error} />;
}
