import { NO_TAXES, planYear, SETTINGS_ID, useSetupFrom, uuidv7, type Edit, type Month, type Objects, type SetupUse, type TaxRules } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { useData, useStore } from '../../data/StoreProvider';
import { today } from '../../data/today';
import { CURRENCY } from '../items/items';
import { useRemoval } from '../items/useRemoval';
import { readPlan } from '../plan/plan';
import { moveUse, rulesOf } from './taxes';

/** Shared by all tax screens. */
function useTaxesState() {
  const store = useStore();
  const { data, error } = useData(readPlan);
  const removal = useRemoval();

  return useMemo(() => {
    const year = planYear(today());
    const uses = data?.uses ?? [];
    const settings = (taxSetups: SetupUse[]): Edit => ({ kind: 'settings', id: SETTINGS_ID, fields: { taxSetups } });

    /** Taxes that no month has any more are removed at the same time, and Undo brings them back. */
    const saveUses = async (next: SetupUse[], added?: Edit) => {
      const left = (data?.setups ?? []).filter(({ id }) => uses.some(({ setupId }) => setupId === id) && !next.some(({ setupId }) => setupId === id));
      const edits = [...(added ? [added] : []), settings(next)];
      if (left.length === 0) {
        await store.save(edits);
        return removal.forget();
      }
      const setups = (deleted: boolean) => left.map(({ id }): Edit => ({ kind: 'tax_setup', id, deleted }));
      await removal.removeWith(left[0]!.name, [...edits, ...setups(true)], [...setups(false), settings(uses), ...(added ? [{ ...added, fields: undefined, deleted: true }] : [])]);
    };

    return {
      data,
      error,
      year,
      now: today().slice(0, 7),
      change: (id: string, fields: Partial<Objects['tax_setup']>) => store.save([{ kind: 'tax_setup', id, fields }]),
      postpone: (id: string | undefined, fields: Partial<Objects['postponement']>) =>
        store.save([{ kind: 'postponement', id: id ?? uuidv7(Date.now(), getRandomBytes(10)), fields }]),
      /** The payment is back in its own month. */
      bringBack: (id: string) => store.save([{ kind: 'postponement', id, deleted: true }]),
      /** Uses a copy of `taxes` from a month on. What starts in the same month is replaced. */
      startWith: (id: string, { name, ...taxes }: TaxRules & { name: string }, from: Month) =>
        saveUses(useSetupFrom(uses, from, id), { kind: 'tax_setup', id, fields: { name, currency: CURRENCY, taxes: rulesOf(taxes) } }),
      startWithNone: (from: Month) => saveUses(useSetupFrom(uses, from, NO_TAXES)),
      /** The month in which a period starts, and what else its form has. */
      changeStart: async (from: Month, to: Month, setup?: { id: string; fields: Partial<Objects['tax_setup']> }) => {
        const edits: Edit[] = setup ? [{ kind: 'tax_setup', ...setup }] : [];
        await store.save(from === to ? edits : [...edits, settings(moveUse(uses, from, to))]);
        if (from !== to) removal.forget();
      },
      /** The months then have the taxes from before them. */
      removePeriod: (from: Month) => saveUses(uses.filter((use) => use.from !== from)),
      removed: removal.removed,
      undo: removal.undo,
      problem: removal.problem,
    };
  }, [store, data, error, removal]);
}

const Context = createContext<ReturnType<typeof useTaxesState> | undefined>(undefined);

export function TaxesProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useTaxesState()}>{children}</Context.Provider>;
}

export function useTaxes() {
  const taxes = useContext(Context);
  if (!taxes) throw new Error('Put a TaxesProvider around the page');
  return taxes;
}
