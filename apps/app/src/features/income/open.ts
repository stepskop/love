/**
 * What is open in the list, or on its own screen on the phone, as it is in the address:
 * an item's id, "new", "once" for one-time pay from a stream that is chosen in the form, "new-<stream id>" or "stream-<stream id>".
 */
export type Open = { what: 'item'; id: string } | { what: 'new-item'; streamId: string } | { what: 'new-once' } | { what: 'stream'; id?: string };

export function readOpen(text: string | undefined): Open | undefined {
  if (!text) return undefined;
  if (text === 'new') return { what: 'stream' };
  if (text === 'once') return { what: 'new-once' };
  if (text.startsWith('new-')) return { what: 'new-item', streamId: text.slice(4) };
  if (text.startsWith('stream-')) return { what: 'stream', id: text.slice(7) };
  return { what: 'item', id: text };
}

export function writeOpen(open: Open): string {
  if (open.what === 'item') return open.id;
  if (open.what === 'new-once') return 'once';
  if (open.what === 'new-item') return `new-${open.streamId}`;
  return open.id === undefined ? 'new' : `stream-${open.id}`;
}
