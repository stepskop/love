import { planYear, type Objects } from '@love/core';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

import type { Store } from '../../data/store';
import { useData, useStore } from '../../data/StoreProvider';
import { today } from '../../data/today';
import { readStreams } from '../income/IncomeProvider';
import { CURRENCY } from '../items/items';
import { useRemoval } from '../items/useRemoval';
import { toSpending } from './spending';

const read = async (store: Store) => {
  const [stored, streams] = await Promise.all([store.list('spending_item'), readStreams(store)]);
  return { ...toSpending(stored), streams };
};

/** Shared by the list and the form, because on the phone they are two screens. */
function useSpendingState() {
  const store = useStore();
  const { data, error } = useData(read);
  const removal = useRemoval();

  return useMemo(
    () => ({
      data,
      error,
      year: planYear(today()),
      now: today().slice(0, 7),
      add: (id: string, fields: Partial<Objects['spending_item']>) => store.save([{ kind: 'spending_item', id, fields: { ...fields, currency: CURRENCY } }]),
      change: (id: string, fields: Partial<Objects['spending_item']>) => store.save([{ kind: 'spending_item', id, fields }]),
      remove: ({ id, name }: { id: string; name: string }) => removal.remove(name, [{ kind: 'spending_item', id }]),
      removed: removal.removed,
      undo: removal.undo,
      problem: removal.problem,
    }),
    [store, data, error, removal],
  );
}

const Context = createContext<ReturnType<typeof useSpendingState> | undefined>(undefined);

export function SpendingProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useSpendingState()}>{children}</Context.Provider>;
}

export function useSpending() {
  const spending = useContext(Context);
  if (!spending) throw new Error('Put a SpendingProvider around the page');
  return spending;
}
