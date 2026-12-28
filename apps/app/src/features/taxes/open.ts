/**
 * The open form, as it is in the address. `new` is for new rates, `start` for the name, the limit
 * and the first month. Without `key`, a tax or a value is a new one.
 */
export type Open = { what: 'new' } | { what: 'start' } | { what: 'tax'; key?: string } | { what: 'value'; key?: string };

export function readOpen(text: string | undefined): Open | undefined {
  if (text === 'new' || text === 'start') return { what: text };
  const [, what, key] = /^(tax|value)(?:-(\w+))?$/.exec(text ?? '') ?? [];
  return what === 'tax' || what === 'value' ? { what, key } : undefined;
}

export function writeOpen(open: Open): string {
  return 'key' in open && open.key !== undefined ? `${open.what}-${open.key}` : open.what;
}
