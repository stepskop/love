import { SETTINGS_ID } from '@love/core';

import type { Store } from '../../data/store';
import { useData } from '../../data/StoreProvider';
import { toStreams, type Stream } from '../income/income';
import { USUAL_REQUESTS, type IssuedItems } from './invoices';

/** What Love itself saves about invoices. The invoices come from Fakturoid, see `useApps`. */
export interface InvoiceData {
  streams: Stream[];
  items: IssuedItems;
  /** How many requests Fakturoid allows in a month. */
  mostRequests: number;
}

async function readInvoiceData(store: Store): Promise<InvoiceData> {
  const [streams, items, issued, settings] = await Promise.all([store.list('income_stream'), store.list('income_item'), store.list('invoice'), store.list('settings')]);
  return {
    streams: toStreams(streams, items),
    items: new Map(issued.flatMap(({ id, items: own }) => (own ? [[id, own] as const] : []))),
    mostRequests: settings.find(({ id }) => id === SETTINGS_ID)?.fakturoidRequests ?? USUAL_REQUESTS,
  };
}

export const useInvoiceData = () => useData(readInvoiceData);
