import { router } from 'expo-router';

/**
 * What is open beside the list, or on its own screen on the phone. It is in the address, so that the
 * back button and a reload work: an item's id, "new", "new-<stream id>" or "stream-<stream id>".
 */
export type Open = { what: 'item'; id: string } | { what: 'new-item'; streamId: string } | { what: 'stream'; id?: string };

/** `open` on /income, `item` on /income/[item]. */
export type Param = 'open' | 'item';

export function readOpen(text: string | undefined): Open | undefined {
  if (!text) return undefined;
  if (text === 'new') return { what: 'stream' };
  if (text.startsWith('new-')) return { what: 'new-item', streamId: text.slice(4) };
  if (text.startsWith('stream-')) return { what: 'stream', id: text.slice(7) };
  return { what: 'item', id: text };
}

export function writeOpen(open: Open): string {
  if (open.what === 'item') return open.id;
  if (open.what === 'new-item') return `new-${open.streamId}`;
  return open.id === undefined ? 'new' : `stream-${open.id}`;
}

/** Beside the list, only the address changes. On the phone, the form slides in as a new screen. */
export function show(open: Open | undefined, wide: boolean, param: Param) {
  if (open === undefined) return wide ? router.replace('/income') : router.dismissTo('/income');
  if (wide) return router.setParams({ [param]: writeOpen(open) });
  return router.push(`/income/${writeOpen(open)}`);
}
