import { planYear, uuidv7, type Edit, type Objects } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import type { Store } from '../../data/store';
import { messageOf, useData, useStore } from '../../data/StoreProvider';
import { today } from '../../data/today';
import type { ItemFields } from './draft';
import { CURRENCY, toStreams, type Stream } from './income';

export type StreamFields = Partial<Omit<Objects['income_stream'], 'currency'>>;

const read = async (store: Store) => {
  const [streams, items] = await Promise.all([store.list('income_stream'), store.list('income_item')]);
  return toStreams(streams, items);
};

/** Shared by the list and the form, because on the phone they are two screens. */
function useIncomeState() {
  const store = useStore();
  const { data: streams, error } = useData(read);
  const [removed, setRemoved] = useState<{ name: string; edits: Edit[] }>();
  const [problem, setProblem] = useState<string>();

  return useMemo(() => {
    const remove = async (name: string, edits: Edit[]) => {
      await store.save(edits.map((edit) => ({ ...edit, deleted: true })));
      setProblem(undefined);
      setRemoved({ name, edits });
    };
    return {
      streams,
      error,
      year: planYear(today()),
      now: today().slice(0, 7),
      saveItem: async (id: string, fields: Partial<ItemFields> & { streamId?: string }) => {
        await store.save([{ kind: 'income_item', id, fields }]);
      },
      saveStream: async (id: string, fields: StreamFields) => {
        const known = streams?.some((stream) => stream.id === id);
        if (known && Object.keys(fields).length === 0) return;
        await store.save([{ kind: 'income_stream', id, fields: { ...fields, ...(!known && { currency: CURRENCY }) } }]);
      },
      removeItem: (item: { id: string; name: string }) => remove(item.name, [{ kind: 'income_item', id: item.id }]),
      /** Its items stay as they are. Without their stream they aren't shown or counted. */
      removeStream: ({ id, name }: Stream) => remove(name, [{ kind: 'income_stream', id }]),
      /** What was removed last, to offer to undo it. */
      removed,
      undo: async () => {
        if (!removed) return;
        try {
          await store.save(removed.edits.map((edit) => ({ ...edit, deleted: false })));
          setRemoved(undefined);
          setProblem(undefined);
        } catch (reason) {
          setProblem(`${removed.name} was not brought back. ${messageOf(reason)}`);
        }
      },
      problem,
    };
  }, [store, streams, error, removed, problem]);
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

export const newId = () => uuidv7(Date.now(), getRandomBytes(10));
