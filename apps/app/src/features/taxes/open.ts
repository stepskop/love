import type { Month } from '@love/core';

/**
 * The open form, as it is in the address. `new` is for new rates, `start` for the name, the limit
 * and the first month. Without `key`, a tax or a value is a new one. `postpone` is about the invoice
 * of one client or job in one month.
 */
export type Open = { what: 'new' } | { what: 'start' } | { what: 'tax'; key?: string } | { what: 'value'; key?: string } | { what: 'postpone'; streamId: string; month: Month };

export function readOpen(text: string | undefined): Open | undefined {
  if (text === 'new' || text === 'start') return { what: text };
  const [, month, streamId] = /^postpone-(\d{4}-\d{2})-([\w-]+)$/.exec(text ?? '') ?? [];
  if (month !== undefined && streamId !== undefined) return { what: 'postpone', streamId, month };
  const [, what, key] = /^(tax|value)(?:-(\w+))?$/.exec(text ?? '') ?? [];
  return what === 'tax' || what === 'value' ? { what, key } : undefined;
}

export function writeOpen(open: Open): string {
  if (open.what === 'postpone') return `postpone-${open.month}-${open.streamId}`;
  return 'key' in open && open.key !== undefined ? `${open.what}-${open.key}` : open.what;
}
