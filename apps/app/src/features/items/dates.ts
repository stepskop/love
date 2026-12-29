import type { IsoDate } from '@love/core';

import { shortName } from './items';

/** "18 Jan", and "18 Jan 2026" outside of `year`. */
export const shortDate = (date: IsoDate, year: number) => `${Number(date.slice(8))} ${shortName(date.slice(0, 7))}${date.startsWith(String(year)) ? '' : ` ${date.slice(0, 4)}`}`;
