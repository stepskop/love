import { planYear, type Month, type Objects } from '@love/core';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import type { Store } from '../../data/store';
import { useData, useStore } from '../../data/StoreProvider';
import { today } from '../../data/today';
import { CURRENCY } from '../items/items';
import { useRemoval } from '../items/useRemoval';
import { firstPlanned, readPlan } from '../plan/plan';
import { toStreams, type Stream } from './income';
import type { IncomeFields } from './IncomeForm';

export type StreamFields = Partial<Omit<Objects['income_stream'], 'currency'>>;

const readIncome = async (store: Store) => {
  const [streams, items, plan] = await Promise.all([store.list('income_stream'), store.list('income_item'), readPlan(store)]);
  return { streams: toStreams(streams, items), plan };
};

/** Shared by the list and the form, because on the phone they are two screens. */
function useIncomeState() {
  const store = useStore();
  const { data, error } = useData(readIncome);
  const year = planYear(today());
  const now = today().slice(0, 7);
  const [chosen, pick] = useState<Month>();
  const picked = chosen ?? firstPlanned(year, now);
  const removal = useRemoval();

  return useMemo(() => {
    const streams = data?.streams;
    return {
      streams,
      postponements: data?.plan.postponements ?? [],
      plan: data?.plan,
      error,
      year,
      now,
      /** The month that Incomes shows. Here, because saving in the form can change it. */
      picked,
      pick,
      saveItem: async (id: string, fields: Partial<IncomeFields> & { streamId?: string }) => {
        await store.save([{ kind: 'income_item', id, fields }]);
      },
      saveStream: async (id: string, fields: StreamFields) => {
        const known = streams?.some((stream) => stream.id === id);
        if (known && Object.keys(fields).length === 0) return;
        await store.save([{ kind: 'income_stream', id, fields: { ...fields, ...(!known && { currency: CURRENCY }) } }]);
      },
      removeItem: (item: { id: string; name: string }) => removal.remove(item.name, [{ kind: 'income_item', id: item.id }]),
      /** Its items stay as they are. Without their stream they aren't shown or counted. */
      removeStream: ({ id, name }: Stream) => removal.remove(name, [{ kind: 'income_stream', id }]),
      removed: removal.removed,
      undo: removal.undo,
      problem: removal.problem,
    };
  }, [store, data, error, removal, year, now, picked]);
}

const Context = createContext<ReturnType<typeof useIncomeState> | undefined>(undefined);

export function IncomeProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useIncomeState()}>{children}</Context.Provider>;
}

export function useIncome() {
  const income = useContext(Context);
  if (!income) throw new Error('Put an IncomeProvider around the page');
  return income;
}
