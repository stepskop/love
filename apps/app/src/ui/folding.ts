export interface Entry {
  key: string;
  /** Removed, and its space is closing. */
  gone: boolean;
}

/** The lines that are there now, with each removed one after what it was after. */
export function withGone(before: Entry[], keys: string[]): Entry[] {
  const next = keys.map((key) => ({ key, gone: false }));
  before.forEach(({ key }, i) => {
    if (keys.includes(key)) return;
    const above = before[i - 1]?.key;
    next.splice(next.findIndex((entry) => entry.key === above) + 1, 0, { key, gone: true });
  });
  return next;
}
