import { DELETED, INCOME, incomeItems, uuidv7, type IncomeItem, type Money } from '@love/core';
import { getRandomBytes, randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';

import { connect } from '../../data/connect';
import type { Status, StoreApi } from '../../data/store';

export interface Income {
  items: IncomeItem[];
  status: Status;
}

/** The income items and what can be done with them. */
export function useIncome() {
  const store = useRef<StoreApi>(undefined);
  const [income, setIncome] = useState<Income>();
  const [error, setError] = useState<string>();
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let latest = 0;
    const load = async () => {
      if (!store.current) return;
      const turn = ++latest;
      try {
        const { changes, status } = await store.current.load();
        // A slower, older answer must not replace a newer one.
        if (turn === latest) setIncome({ items: incomeItems(changes), status });
      } catch (reason) {
        setError(messageOf(reason));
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

  const save = async (entityId: string, fields: Record<string, unknown>) => {
    if (Object.keys(fields).length === 0) return;
    await store.current?.save({ key: randomUUID(), entity: INCOME, entityId, fields });
  };

  return {
    income,
    error,
    blocked,
    add: (name: string, amount: Money) => save(uuidv7(Date.now(), getRandomBytes(10)), { name, amount }),
    edit: (id: string, fields: { name?: string; amount?: Money }) => save(id, fields),
    setDeleted: (id: string, deleted: boolean) => save(id, { [DELETED]: deleted }),
    sync: () => store.current?.sync(),
  };
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
