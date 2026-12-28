import type { IsoDate } from '@love/core';

const two = (value: number) => String(value).padStart(2, '0');

/** Today where the user is. `packages/core` never reads the clock, so it gets this. */
export function today(): IsoDate {
  const now = new Date();
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
