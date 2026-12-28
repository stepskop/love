import { planYear, SETTINGS_ID, useSetupFrom, uuidv7, type Month, type Objects, type SetupUse, type TaxPreset, type TaxSetup } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { useData, useStore } from '../../data/StoreProvider';
import { today } from '../../data/today';
import { CURRENCY } from '../items/items';
import { useRemoval } from '../items/useRemoval';
import { readPlan } from '../plan/plan';
import { freeName, rulesOf } from './taxes';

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
      add: (id: string, fields: Pick<Objects['tax_setup'], 'name' | 'taxes'>) => store.save([{ kind: 'tax_setup', id, fields: { ...fields, currency: CURRENCY } }]),
      change: (id: string, fields: Partial<Objects['tax_setup']>) => store.save([{ kind: 'tax_setup', id, fields }]),
      postpone: (id: string | undefined, fields: Partial<Objects['postponement']>) =>
        store.save([{ kind: 'postponement', id: id ?? uuidv7(Date.now(), getRandomBytes(10)), fields }]),
      /** The payment is back in its own month. */
      bringBack: (id: string) => store.save([{ kind: 'postponement', id, deleted: true }]),
      use: (setupId: string, from: string) => store.save([settings(useSetupFrom(data?.uses ?? [], from, setupId))]),
      /** The preset becomes the user's own setup, which is then used. */
      usePreset: (id: string, { template }: TaxPreset, from: Month) =>
        store.save([
          { kind: 'tax_setup', id, fields: { name: freeName(template.name, data?.setups ?? []), currency: CURRENCY, taxes: rulesOf(template) } },
          settings(useSetupFrom(data?.uses ?? [], from, id)),
        ]),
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
