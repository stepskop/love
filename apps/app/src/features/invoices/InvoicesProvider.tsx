import type { Invoice } from '@love/connections';
import { uuidv7, type Edit } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import { connectedTo, useApps } from '../../data/AppsProvider';
import { useStore } from '../../data/StoreProvider';
import { today } from '../../data/today';
import { openForm } from '../items/useForms';
import { newDraft, readInvoice, type InvoiceDraft } from './invoices';
import { useInvoiceData } from './useInvoiceData';

/** Shared by the list and the form, because on the phone they are two screens. */
function useInvoicesState() {
  const store = useStore();
  const { now, error: unknown, issue } = useApps();
  const connected = connectedTo('fakturoid', now);
  const { data, error } = useInvoiceData();
  // Closing the form keeps what is in it, until the invoice is issued.
  const [draft, setDraft] = useState<InvoiceDraft>();
  const [issued, setIssued] = useState<Invoice>();

  /** Once there is something to fill it in from. */
  const start = useCallback(() => {
    if (!connected || !data) return;
    setIssued(undefined);
    setDraft((before) => before ?? newDraft(uuidv7(Date.now(), getRandomBytes(10)), { clients: connected.data.clients, streams: data.streams }, today()));
  }, [connected, data]);

  return useMemo(
    () => ({
      loaded: now !== undefined && data !== undefined,
      error: error ?? unknown,
      cannotConnect: now?.cannotConnect,
      connected,
      data,
      draft,
      setDraft,
      start,
      /** The one that was issued last, until the next one is started. */
      issued,
      open: () => {
        start();
        openForm('/invoices', 'new');
      },
      /** Returns the invoice. Fails with a message for the person, and never tries again by itself. */
      issueDraft: async (): Promise<Invoice> => {
        const { ready } = readInvoice(draft!, connected!.data);
        const { invoice, items } = ready!;
        const { clientId } = invoice;
        const edits: Edit[] = [{ kind: 'invoice', id: invoice.id, fields: { items } }];
        for (const stream of data!.streams) {
          if (stream.id === draft!.streamId) {
            if (stream.clientId !== clientId) edits.push({ kind: 'income_stream', id: stream.id, fields: { fakturoidClient: clientId } });
          } else if (draft!.streamId !== '' && stream.clientId === clientId) edits.push({ kind: 'income_stream', id: stream.id, fields: { fakturoidClient: '' } });
        }
        // First, because Fakturoid doesn't know what of it reaches the bank.
        await store.save(edits);
        const made = await issue(invoice);
        setIssued(made);
        setDraft(undefined);
        return made;
      },
    }),
    [store, now, unknown, error, data, connected, draft, issued, start, issue],
  );
}

const Context = createContext<ReturnType<typeof useInvoicesState> | undefined>(undefined);

export function InvoicesProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useInvoicesState()}>{children}</Context.Provider>;
}

export function useInvoices() {
  const invoices = useContext(Context);
  if (!invoices) throw new Error('Put an InvoicesProvider around the page');
  return invoices;
}
