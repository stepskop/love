/** The open form, as it is in the address beside the setup. Without `key`, it is for a new one. */
export type Open = { what: 'new' } | { what: 'setup' } | { what: 'use' } | { what: 'tax' | 'value'; key?: string };

export function readOpen(text: string | undefined): Open | undefined {
  if (text === 'new' || text === 'setup' || text === 'use') return { what: text };
  const [, what, key] = /^(tax|value)(?:-(\w+))?$/.exec(text ?? '') ?? [];
  return what === 'tax' || what === 'value' ? { what, key } : undefined;
}

export function writeOpen(open: Open): string {
  return 'key' in open && open.key !== undefined ? `${open.what}-${open.key}` : open.what;
}
