import { uuidv7, type Edit, type Objects, type OlderValue, type Stored } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';

import { connect } from '../../data/connect';
import type { Status, Store } from '../../data/store';

export type IncomeItem = Stored<'income_rule'>;
export type IncomeFields = Objects['income_rule'];

export interface Income {
  items: IncomeItem[];
  deleted: IncomeItem[];
  status: Status;
}

/** The income items and what can be done with them. */
export function useIncome() {
  const store = useRef<Store>(undefined);
  const [income, setIncome] = useState<Income>();
  const [error, setError] = useState<string>();
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let loading = false;
    let again = false;
    // One read at a time. During a first sync the data changes faster than the page can show it.
    const load = async () => {
      again = true;
      if (loading || !store.current) return;
      loading = true;
      try {
        while (again) {
          again = false;
          setIncome(await read(store.current));
        }
      } catch (reason) {
        setError(messageOf(reason));
      } finally {
        loading = false;
      }
    };
    connect({ onChange: () => void load(), onBlocked: setBlocked }).then(
      (connected) => {
        store.current = connected;
        void load();
      },
      (reason) => setError(messageOf(reason)),
    );
  }, []);

  const save = async (edit: Omit<Edit, 'kind'>) => store.current?.save([{ kind: 'income_rule', ...edit }]);

  return {
    income,
    error,
    blocked,
    add: (fields: IncomeFields) => save({ id: uuidv7(Date.now(), getRandomBytes(10)), fields }),
    edit: (id: string, fields: Partial<IncomeFields>) => save({ id, fields }),
    setDeleted: (id: string, deleted: boolean) => save({ id, deleted }),
    history: async (id: string): Promise<OlderValue<'income_rule'>[]> => (await store.current?.history('income_rule', id)) ?? [],
    sync: () => store.current?.sync(),
  };
}

async function read(store: Store): Promise<Income> {
  const items = await store.list('income_rule');
  const deleted = await store.list('income_rule', { deleted: true });
  return { items, deleted, status: await store.status() };
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
