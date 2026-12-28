import { planYear, SETTINGS_ID, useSetupFrom, uuidv7, type Objects, type SetupUse, type TaxSetup } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { useData, useStore } from '../../data/StoreProvider';
import { today } from '../../data/today';
import { CURRENCY } from '../items/items';
import { useRemoval } from '../items/useRemoval';
import { readPlan } from '../plan/plan';
import { rulesOf, TEMPLATES } from './taxes';

/** Shared by all tax screens. */
function useTaxesState() {
  const store = useStore();
  const { data, error } = useData(readPlan);
  const removal = useRemoval();

  return useMemo(() => {
    const year = planYear(today());
    const settings = (taxSetups: SetupUse[]) => ({ kind: 'settings', id: SETTINGS_ID, fields: { taxSetups } }) as const;
    return {
      data,
      error,
      year,
      now: today().slice(0, 7),
      /** The first choice. The others are saved too, to compare with and to switch to. */
      start: async (chosen: number) => {
        const setups = TEMPLATES.map(({ template }, i) => ({
          kind: 'tax_setup' as const,
          id: uuidv7(Date.now() + i, getRandomBytes(10)), // So that they stay in this order.
          fields: { name: template.name, currency: CURRENCY, taxes: rulesOf(template) },
        }));
        await store.save([...setups, settings([{ from: `${year}-01`, setupId: setups[chosen]!.id }])]);
      },
      add: (id: string, fields: Pick<Objects['tax_setup'], 'name' | 'taxes'>) => store.save([{ kind: 'tax_setup', id, fields: { ...fields, currency: CURRENCY } }]),
      change: (id: string, fields: Partial<Objects['tax_setup']>) => store.save([{ kind: 'tax_setup', id, fields }]),
      postpone: (id: string | undefined, fields: Partial<Objects['postponement']>) =>
        store.save([{ kind: 'postponement', id: id ?? uuidv7(Date.now(), getRandomBytes(10)), fields }]),
      /** The payment is back in its own month. */
      bringBack: (id: string) => store.save([{ kind: 'postponement', id, deleted: true }]),
      use: (setupId: string, from: string) => store.save([settings(useSetupFrom(data?.uses ?? [], from, setupId))]),
      remove: ({ id, name }: TaxSetup) => removal.remove(name, [{ kind: 'tax_setup', id }]),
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
