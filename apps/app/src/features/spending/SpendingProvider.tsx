import { correctionId, planYear, type Month, type Objects } from '@love/core';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { useData, useStore } from '../../data/StoreProvider';
import { today } from '../../data/today';
import { CURRENCY } from '../items/items';
import { useRemoval } from '../items/useRemoval';
import { firstPlanned, readPlan } from '../plan/plan';

/** Shared by the list and the form, because on the phone they are two screens. */
function useSpendingState() {
  const store = useStore();
  const { data, error } = useData(readPlan);
  const removal = useRemoval();
  const year = planYear(today());
  const now = today().slice(0, 7);
  const [chosen, pick] = useState<Month>();
  const picked = chosen ?? firstPlanned(year, now);

  return useMemo(
    () => ({
      data,
      error,
      year,
      now,
      /** The month that Expenses shows. Here, because saving in the form can change it. */
      picked,
      pick,
      add: (id: string, fields: Partial<Objects['spending_item']>) => store.save([{ kind: 'spending_item', id, fields: { ...fields, currency: CURRENCY } }]),
      change: (id: string, fields: Partial<Objects['spending_item']>) => store.save([{ kind: 'spending_item', id, fields }]),
      remove: ({ id, name }: { id: string; name: string }) => removal.remove(name, [{ kind: 'spending_item', id }]),
      /** Here, so that it can be undone like an expense. */
      removeCorrection: (month: Month, name: string) => removal.remove(name, [{ kind: 'correction', id: correctionId(month) }]),
      /** What was put in or taken out stays saved for undoing, and doesn't count without them. */
      removeSavings: ({ id, name }: { id: string; name: string }) => removal.remove(name, [{ kind: 'savings', id }]),
      removePayment: ({ id, name }: { id: string; name: string }) => removal.remove(name, [{ kind: 'savings_move', id }]),
      removed: removal.removed,
      undo: removal.undo,
      problem: removal.problem,
    }),
    [store, data, error, removal, year, now, picked],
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
