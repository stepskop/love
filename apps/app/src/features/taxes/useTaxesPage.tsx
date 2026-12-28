import { NO_TAXES, type TaxSetup } from '@love/core';
import { useRef, type ReactNode } from 'react';

import { Text, useTheme } from '../../ui';
import { useForms, type Param } from '../items/useForms';
import { readOpen, writeOpen, type Open } from './open';
import { NewRatesForm, StartForm } from './PeriodForms';
import { TaxForm } from './TaxForm';
import { NO_SETUP, periodIn, periodsOf, rulesOf, taxesIn, type Period } from './taxes';
import { useTaxes } from './TaxesProvider';
import { ValueForm } from './ValueForm';

/** What the wide and the narrow layout have in common. `from` in the address is the first month of another period that is shown. */
export function useTaxesPage(from: string | undefined, address: string | undefined, param: Param) {
  const { data, year, now, change, startWith, changeStart, removePeriod, ...rest } = useTaxes();
  const { wide } = useTheme();
  const all = periodsOf(data?.uses ?? []);
  // The month that the page is about, which is later than now in December.
  const current = periodIn(all, now > `${year}-01` ? now : `${year}-01`);
  const period = all.find((one) => one.from === from) ?? current;
  const setupIn = ({ setupId }: Period) => (setupId === NO_TAXES ? NO_SETUP : data?.setups.find(({ id }) => id === setupId));
  const setup = period && setupIn(period);
  const open = readOpen(address);
  const paramsOf = (one: Period | undefined): Record<string, string> => (one && one.from !== current?.from ? { from: one.from } : {});
  const { move, onOpen, create, saved, showSaved } = useForms<Open>('/taxes', param, writeOpen, paramsOf(period));
  // Which period to show after the form closes, when it isn't the same one.
  const next = useRef<Record<string, string>>(undefined);

  const onClose = () => {
    move(undefined, next.current);
    next.current = undefined;
  };

  const form = (): { title: string; content: ReactNode } | undefined => {
    if (!open || !data || !period || !setup) return undefined;
    const taxed = setup.id !== NO_TAXES;
    const key = `${period.from} ${writeOpen(open)}`;
    // The phone has the title over the form already.
    const heading = (text: string) => (wide ? text : undefined);
    const others = all.filter((one) => one !== period).map((one) => one.from);

    if (open.what === 'start') {
      const title = taxed ? 'Name, limit and start' : 'Start';
      const onSave = async (to: string, after: TaxSetup | undefined) => {
        // Only what was changed, so that a change on another device stays.
        const fields = after && {
          ...(after.name !== setup.name && { name: after.name }),
          ...(after.yearlyIncomeLimit !== setup.yearlyIncomeLimit && { taxes: rulesOf(after) }),
        };
        await changeStart(period.from, to, fields && Object.keys(fields).length > 0 ? { id: setup.id, fields } : undefined);
        next.current = { from: to };
        showSaved(to);
      };
      const onRemove = async () => {
        await removePeriod(period.from);
        next.current = {};
      };
      return { title, content: <StartForm key={key} setup={taxed ? setup : undefined} from={period.from} year={year} taken={others} title={heading(title)} onSave={onSave} onRemove={onRemove} onClose={onClose} /> };
    }
    // The rest is about what is taxed.
    if (!taxed) return undefined;

    if (open.what === 'new') {
      const onAdd = async (month: string) => {
        await create(open, (id) => startWith(id, { name: setup.name, ...rulesOf(setup) }, month));
        next.current = { from: month };
        showSaved(month);
      };
      const title = 'New rates from a month';
      return { title, content: <NewRatesForm key={key} name={setup.name} year={year} taken={[period.from, ...others]} title={heading(title)} onAdd={onAdd} onClose={onClose} /> };
    }

    const onSave = async (after: TaxSetup) => {
      await change(setup.id, { taxes: rulesOf(after) });
      showSaved(savedKey(period, after, setup, open));
    };
    const shared = { setup, year, data, onSave, onClose };
    const gone = { title: 'Not here any more', content: <Text color="inkSoft">This was removed, maybe on another device.</Text> };
    if (open.what === 'value') {
      const value = setup.values.find((one) => one.key === open.key);
      if (open.key !== undefined && !value) return gone;
      return { title: value ? `Editing ${value.key}` : 'New shared value', content: <ValueForm key={key} {...shared} value={value} title={heading(value ? `Editing ${value.key}` : 'New shared value')} /> };
    }
    const rule = setup.rules.find((one) => one.key === open.key);
    if (open.key !== undefined && !rule) return gone;
    return { title: rule ? `Editing ${rule.name}` : 'New tax', content: <TaxForm key={key} {...shared} rule={rule} title={heading(rule ? `Editing ${rule.name}` : 'New tax')} /> };
  };

  // On a wide screen a form opens where its line is. This one has no line, because it was removed.
  const lines = open?.what === 'tax' ? setup?.rules : setup?.values;
  const alone = wide && open !== undefined && 'key' in open && open.key !== undefined && !lines?.some(({ key }) => key === open.key);

  const shown = (one: Period) => {
    const setup = setupIn(one);
    // Taxes from a newer version of the app have only a name.
    const name = setup?.name ?? (data?.unreadable.setups.find(({ id }) => id === one.setupId)?.name || 'Taxes');
    return { ...one, setup, name, ...(setup && data && { numbers: taxesIn(one, setup, data, year) }) };
  };

  return {
    ...rest,
    data,
    year,
    alone,
    current: current && shown(current),
    others: all.filter((one) => one !== current).map(shown),
    /** The first month of the period that the form is about. */
    picked: period?.from,
    open,
    saved,
    /** Opens a form of a period. */
    onOpen: (one: Period, next: Open) => onOpen(next, paramsOf(one)),
    /** Unfolds another period, or folds it. */
    show: (one: Period | undefined) => onOpen(undefined, paramsOf(one)),
    close: () => onOpen(undefined),
    form: form(),
  };
}

/** What is marked as saved: the tax or the value, which can have a new key now. */
function savedKey({ from }: Period, next: TaxSetup, before: TaxSetup, open: Extract<Open, { key?: string }>): string {
  const [now, old] = open.what === 'tax' ? [next.rules, before.rules] : [next.values, before.values];
  const at = open.key === undefined ? now.length - 1 : old.findIndex(({ key }) => key === open.key);
  // Shorter after removing.
  return now.length < old.length ? '' : `${from} ${open.what} ${now[at]?.key}`;
}

export type TaxesPageState = ReturnType<typeof useTaxesPage>;
export type ShownPeriod = TaxesPageState['others'][number];
