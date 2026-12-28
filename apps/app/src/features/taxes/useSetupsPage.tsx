import type { TaxSetup } from '@love/core';
import type { ReactNode } from 'react';

import { Text, useTheme } from '../../ui';
import { useForms, type Param } from '../items/useForms';
import { readOpen, writeOpen, type Open } from './open';
import { NewSetupForm, SetupForm, UseForm } from './SetupForms';
import { TaxForm } from './TaxForm';
import { rulesOf, usedNow, yearWith } from './taxes';
import { useTaxes } from './TaxesProvider';
import { ValueForm } from './ValueForm';

/** What the wide and the narrow layout have in common. `chosen` is the setup in the address. */
export function useSetupsPage(chosen: string | undefined, address: string | undefined, param: Param) {
  const { data, year, now, add, change, use, remove, ...rest } = useTaxes();
  const { wide } = useTheme();
  const setups = data?.setups ?? [];
  const uses = data?.uses ?? [];
  // In the month that the page is about, which is later than now in December.
  const inUse = usedNow(uses, now > `${year}-01` ? now : `${year}-01`);
  const setup = setups.find(({ id }) => id === chosen) ?? setups.find(({ id }) => id === inUse) ?? setups[0];
  const { move, onOpen, guard, create } = useForms<Open>('/taxes/setups', param, writeOpen, setup ? { setup: setup.id } : {});
  const typed = readOpen(address);
  // Beside the setup there is always something open.
  const firstTax = setup?.rules[0];
  const open: Open | undefined = typed ?? (wide && setup ? (firstTax ? { what: 'tax', key: firstTax.key } : { what: 'tax' }) : undefined);

  const form = (): { title: string; content: ReactNode } | undefined => {
    if (!open || !data) return undefined;
    const onCancel = () => move(undefined);
    if (open.what === 'new') {
      const onAdd = async (fields: Parameters<typeof add>[1]) => {
        const id = await create(open, (id) => add(id, fields));
        move(undefined, { setup: id });
      };
      return { title: 'New setup', content: <NewSetupForm {...guard} setups={setups} onCancel={onCancel} onAdd={onAdd} /> };
    }
    if (!setup) return undefined;

    const key = `${setup.id} ${writeOpen(open)}`;
    const onSave = async (next: TaxSetup) => {
      await change(setup.id, { ...(next.name !== setup.name && { name: next.name }), taxes: rulesOf(next) });
      move(undefined);
    };
    const shared = { ...guard, setup, year, data, onCancel, onSave };
    if (open.what === 'setup') {
      const onRemove = async () => {
        await remove(setup);
        move(undefined, {});
      };
      return { title: setup.name, content: <SetupForm key={key} {...shared} onRemove={uses.some(({ setupId }) => setupId === setup.id) ? undefined : onRemove} /> };
    }
    if (open.what === 'use') {
      const onUse = async (from: string) => {
        await use(setup.id, from);
        move(undefined);
      };
      return { title: setup.name, content: <UseForm key={key} {...shared} onUse={onUse} /> };
    }
    const gone = { title: 'Not here any more', content: <Text color="inkSoft">This was removed, maybe on another device.</Text> };
    if (open.what === 'value') {
      const value = setup.values.find((one) => one.key === open.key);
      if (open.key !== undefined && !value) return gone;
      return { title: value?.key ?? 'New shared value', content: <ValueForm key={key} {...shared} value={value} /> };
    }
    const rule = setup.rules.find((one) => one.key === open.key);
    if (open.key !== undefined && !rule) return gone;
    return { title: rule?.name ?? 'New tax', content: <TaxForm key={key} {...shared} rule={rule} /> };
  };

  return {
    ...rest,
    year,
    loaded: data !== undefined,
    unreadable: data?.unreadable.setups ?? [],
    setups: data ? setups.map((one) => ({ setup: one, inUse: one.id === inUse, ...yearWith(one, data, year) })) : [],
    setup,
    uses,
    open,
    onOpen,
    /** Shows another setup. */
    choose: (id: string) => onOpen(undefined, { setup: id }),
    close: () => onOpen(undefined),
    form: form(),
  };
}

export type SetupsPageState = ReturnType<typeof useSetupsPage>;
