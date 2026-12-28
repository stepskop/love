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
  const [problem, setProblem] = useState<string>();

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
          setError(undefined);
        }
      } catch (reason) {
        // In the browser, the connection can be lost. What is on the screen stays, with the new status.
        const status = await store.current.status();
        setIncome((shown) => shown && { ...shown, status });
        setError(messageOf(reason));
      } finally {
        loading = false;
      }
    };
    connect().then(
      (connected) => {
        store.current = connected;
        connected.subscribe(() => void load());
        void load();
      },
      (reason) => setError(messageOf(reason)),
    );
  }, []);

  const save = async (edit: Omit<Edit, 'kind'>) => store.current?.save([{ kind: 'income_rule', ...edit }]);

  return {
    income,
    error,
    newId: () => uuidv7(Date.now(), getRandomBytes(10)),
    add: (id: string, fields: IncomeFields) => save({ id, fields }),
    edit: (id: string, fields: Partial<IncomeFields>) => save({ id, fields }),
    /** Why the last delete or restore didn't work. A form shows its own problems. */
    problem,
    setDeleted: (id: string, deleted: boolean) =>
      save({ id, deleted }).then(
        () => setProblem(undefined),
        (reason) => setProblem(`This was not saved. ${messageOf(reason)}`),
      ),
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
