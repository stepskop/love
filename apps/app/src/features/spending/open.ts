/** The open item, as it is in the address: its id, "once" for a new one-time expense, or "new-<group>". */
export type Open = { what: 'item'; id: string } | { what: 'new'; group?: string };

export function readOpen(text: string | undefined): Open | undefined {
  if (!text) return undefined;
  if (text === 'once') return { what: 'new' };
  if (text.startsWith('new-')) return { what: 'new', group: text.slice(4) };
  return { what: 'item', id: text };
}

export function writeOpen(open: Open): string {
  if (open.what === 'item') return open.id;
  return open.group === undefined ? 'once' : `new-${open.group}`;
}
