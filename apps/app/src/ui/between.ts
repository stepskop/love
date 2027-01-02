/** Something changes place or size. */
export const MOVE_MS = 280;
/** Something appears or goes away. */
export const FADE_MS = 180;
/** An amount counts to its new value. */
export const COUNT_MS = 420;

/** The logo stays at least this long when the app starts, because a shorter look at it is only a flash. */
export const OPENING_MS = 600;

/** In the smallest unit of a currency that has a hundred of them. */
const WHOLE = 100;

/** Money on its way from one amount to another, from 0 to 1. Without haléře, unless one of the two has some. */
export function between(from: number, to: number, part: number): number {
  if (part >= 1) return to;
  if (part <= 0) return from;
  const step = from % WHOLE === 0 && to % WHOLE === 0 ? WHOLE : 1;
  return Math.round((from + (to - from) * part) / step) * step;
}
