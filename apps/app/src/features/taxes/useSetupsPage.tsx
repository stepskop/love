import { NO_TAXES, type TaxSetup } from '@love/core';
import { useRef, type ReactNode } from 'react';

import { Text, useTheme } from '../../ui';
import { useForms, type Param } from '../items/useForms';
import { readOpen, writeOpen, type Open } from './open';
import { NewSetupForm, SetupForm, UseForm } from './SetupForms';
import { TaxForm } from './TaxForm';
import { isTaxed, NO_SETUP, rulesOf, usedNow, usesFrom, yearWith } from './taxes';
import { useTaxes } from './TaxesProvider';
import { ValueForm } from './ValueForm';

/** What the wide and the narrow layout have in common. `chosen` is the setup in the address. */
export function useSetupsPage(chosen: string | undefined, address: string | undefined, param: Param) {
  const { data, year, now, add, change, use, remove, ...rest } = useTaxes();
  const { wide } = useTheme();
  const own = data?.setups ?? [];
  const uses = usesFrom(data?.uses ?? [], year);
  const setups = [NO_SETUP, ...own];
  const open = readOpen(address);
  // In the month that the page is about, which is later than now in December.
  const inUse = usedNow(uses, now > `${year}-01` ? now : `${year}-01`);
  const setup = setups.find(({ id }) => id === chosen) ?? setups.find(({ id }) => id === inUse) ?? NO_SETUP;
  const { move, onOpen, create, saved, showSaved } = useForms<Open>('/taxes/setups', param, writeOpen, { setup: setup.id });
  // Which setup to show after the form closes, when it isn't the same one.
  const next = useRef<Record<string, string>>(undefined);

  const onClose = () => {
    move(undefined, next.current);
    next.current = undefined;
  };

  const form = (): { title: string; content: ReactNode } | undefined => {
    if (!open || !data) return undefined;
    if (open.what === 'new') {
      const onAdd = async (fields: Parameters<typeof add>[1]) => {
        const id = await create(open, (id) => add(id, fields));
        next.current = { setup: id };
        showSaved(id);
      };
      return { title: 'New setup', content: <NewSetupForm setups={own} empty={open.empty} onAdd={onAdd} onClose={onClose} /> };
    }
    if (open.what === 'use') {
      const onUse = async (from: string) => {
        await use(setup.id, from);
        showSaved(setup.id);
      };
      const name = setup.id === NO_TAXES ? 'no taxes' : setup.name;
      return { title: setup.name, content: <UseForm key={setup.id} name={name} year={year} onUse={onUse} onClose={onClose} /> };
    }
    // The rest is about what the user's own setup is made of.
    if (!own.includes(setup)) return undefined;

    const key = `${setup.id} ${writeOpen(open)}`;
    const onSave = async (next: TaxSetup) => {
      await change(setup.id, { ...(next.name !== setup.name && { name: next.name }), taxes: rulesOf(next) });
      showSaved(savedKey(next, setup, open));
    };
    const shared = { setup, year, data, onSave, onClose };
    if (open.what === 'setup') {
      const onRemove = async () => {
        await remove(setup);
        next.current = {};
      };
      return { title: setup.name, content: <SetupForm key={key} {...shared} onRemove={uses.some(({ setupId }) => setupId === setup.id) ? undefined : onRemove} /> };
    }
    // The phone has the name over the form already.
    const heading = (name: string | undefined, fresh: string) => (wide ? (name === undefined ? fresh : `Editing ${name}`) : undefined);
    const gone = { title: 'Not here any more', content: <Text color="inkSoft">This was removed, maybe on another device.</Text> };
    if (open.what === 'value') {
      const value = setup.values.find((one) => one.key === open.key);
      if (open.key !== undefined && !value) return gone;
      return { title: value?.key ?? 'New shared value', content: <ValueForm key={key} {...shared} value={value} title={heading(value?.key, 'New shared value')} /> };
    }
    const rule = setup.rules.find((one) => one.key === open.key);
    if (open.key !== undefined && !rule) return gone;
    return { title: rule?.name ?? 'New tax', content: <TaxForm key={key} {...shared} rule={rule} title={heading(rule?.name, 'New tax')} /> };
  };

  // On a wide screen a form opens where its line is. This one has no line, because it is new or it was removed.
  const lineOf = open?.what === 'tax' ? setup.rules : open?.what === 'value' ? setup.values : undefined;
  const alone = wide && (open?.what === 'new' || (open !== undefined && 'key' in open && open.key !== undefined && !lineOf?.some(({ key }) => key === open.key)));

  return {
    ...rest,
    alone,
    year,
    loaded: data !== undefined,
    unreadable: data?.unreadable.setups ?? [],
    setups: data ? setups.map((one) => ({ setup: one, inUse: one.id === inUse, ...yearWith(one, data, year) })) : [],
    setup,
    uses,
    taxed: isTaxed(uses),
    open,
    saved,
    onOpen,
    /** Shows another setup. */
    choose: (id: string) => onOpen(undefined, { setup: id }),
    close: () => onOpen(undefined),
    form: form(),
  };
}

/** What is marked as saved: the tax or the value, which can have a new key now, or else the setup. */
function savedKey(next: TaxSetup, before: TaxSetup, open: Open): string {
  if (open.what !== 'tax' && open.what !== 'value') return next.id;
  const [now, old] = open.what === 'tax' ? [next.rules, before.rules] : [next.values, before.values];
  const at = open.key === undefined ? now.length - 1 : old.findIndex(({ key }) => key === open.key);
  // Shorter after removing.
  return now.length < old.length ? '' : `${next.id} ${open.what} ${now[at]?.key}`;
}

export type SetupsPageState = ReturnType<typeof useSetupsPage>;
