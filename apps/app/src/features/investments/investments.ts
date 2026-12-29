import type { Holding, Portfolio } from '@love/connections';
import { roundHalfAway, type Money } from '@love/core';

import type { ColorName } from '../../ui/colors';

/** Shown without cents, which don't matter in a portfolio. */
export const inWhole = (minor: number, currency: string): Money => ({ minor: roundHalfAway(minor / 100) * 100, currency });

/** "26.6%". Undefined when there is nothing to compare with. */
export function percentOf(part: number, whole: number): string | undefined {
  if (whole <= 0) return undefined;
  const percent = Math.abs((part / whole) * 100).toFixed(1);
  return `${part < 0 && percent !== '0.0' ? '−' : ''}${percent}%`;
}

export interface Slice extends Holding {
  color: ColorName;
  /** "59.2%" */
  share: string;
}

const COLORS: ColorName[] = ['chartIncome', 'chartSecond', 'chartThird'];
const OTHERS: ColorName = 'buttonQuiet';

/** Every holding with its color. The three largest have their own, and the others share one. */
export function slicesOf({ holdings }: Pick<Portfolio, 'holdings'>): Slice[] {
  const all = holdings.reduce((sum, { value }) => sum + value, 0);
  return holdings.map((holding, i) => ({ ...holding, color: COLORS[i] ?? OTHERS, share: percentOf(holding.value, all) ?? '0.0%' }));
}

/** For the bar: the others are one part. */
export function partsOf(slices: Slice[]) {
  const own = slices.slice(0, COLORS.length);
  const others = slices.slice(COLORS.length).reduce((sum, { value }) => sum + value, 0);
  const all = own.reduce((sum, { value }) => sum + value, others);
  return [
    ...own.map(({ name, value, color, share }) => ({ name: `${name} ${share}`, share: value, color })),
    ...(others > 0 ? [{ name: `Others ${percentOf(others, all)}`, share: others, color: OTHERS }] : []),
  ];
}
