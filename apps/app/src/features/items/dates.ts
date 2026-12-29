import { isDate, type IsoDate } from '@love/core';

import { shortName } from './items';

/** "8.4.2038", also with other signs between the numbers. */
export function readDate(text: string): IsoDate | undefined {
  const match = /^(\d{1,2})[. /-]+(\d{1,2})[. /-]+(\d{4})$/.exec(text.trim());
  const date = match && `${match[3]}-${match[2]!.padStart(2, '0')}-${match[1]!.padStart(2, '0')}`;
  return isDate(date) ? date : undefined;
}

/** The way `readDate` reads it: "8.4.2038" */
export function typedDate(date: IsoDate): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day}.${month}.${year}`;
}

/** "18 Jan", and "18 Jan 2026" outside of `year`. */
export const shortDate = (date: IsoDate, year: number) => `${Number(date.slice(8))} ${shortName(date.slice(0, 7))}${date.startsWith(String(year)) ? '' : ` ${date.slice(0, 4)}`}`;
