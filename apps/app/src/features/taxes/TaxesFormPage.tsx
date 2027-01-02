import { NO_TAXES, type TaxSetup } from '@love/core';
import { useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';

import { Gone } from '../items/FormWindow';
import { useFormsContext } from '../items/FormsProvider';
import { useForm } from '../items/useForms';
import { readOpen, type Open } from './open';
import { NewRatesForm, StartForm } from './PeriodForms';
import { PostponeForm } from './PostponeForm';
import { TaxForm } from './TaxForm';
import { invoicesOf, rulesOf, type Move, type Period } from './taxes';
import { useTaxes } from './TaxesProvider';
import { periodsIn } from './useTaxesPage';
import { ValueForm } from './ValueForm';

/** The form of a tax, a shared value, a period or a postponed invoice, over the taxes. `from` in the address is the first month of its period. */
export function TaxesFormPage() {
  const { item, from } = useLocalSearchParams<{ item: string; from?: string }>();
  const { data, year, now, change, startWith, changeStart, removePeriod, postpone } = useTaxes();
  const { showSaved } = useFormsContext();
  const { close, create, work, steady } = useForm('/taxes', `${from} ${item}`);
  // Which period to unfold after the form closes, when it isn't the same one.
  const next = useRef<Record<string, string>>(undefined);
  const onClose = () => close(next.current);

  const open = readOpen(item);
  const { all, current, setupIn } = periodsIn({ data, year, now });
  const period = from === undefined ? current : all.find((one) => one.from === from);
  const setup = period && setupIn(period);
  if (!data || !open) return null;
  if (open.what === 'postpone') {
    const invoice = invoicesOf(data, year).find(({ streamId, month }) => streamId === open.streamId && month === open.month);
    if (!invoice) return steady(<Gone onClose={onClose} />);
    const onSave = async (move: Move) => {
      await postpone(invoice, move);
      showSaved(item);
    };
    return steady(<PostponeForm key={item} invoice={invoice} data={data} year={year} onSave={work(onSave)} onClose={onClose} />);
  }
  if (!period || !setup) return steady(<Gone onClose={onClose} />);
  const taxed = setup.id !== NO_TAXES;
  const key = `${period.from} ${item}`;
  const others = all.filter((one) => one !== period).map((one) => one.from);

  if (open.what === 'start') {
    const onSave = async (to: string, after: TaxSetup | undefined) => {
      // Only what was changed, so that a change on another device stays.
      const fields = after && {
        ...(after.name !== setup.name && { name: after.name }),
        ...(after.yearlyIncomeLimit !== setup.yearlyIncomeLimit && { taxes: rulesOf(after) }),
      };
      await changeStart(period.from, to, fields && Object.keys(fields).length > 0 ? { id: setup.id, fields } : undefined);
      if (to !== period.from) next.current = { from: to };
      showSaved(to);
    };
    const onRemove = async () => {
      await removePeriod(period.from);
      next.current = {};
    };
    return steady(
      <StartForm
        key={key}
        setup={taxed ? setup : undefined}
        from={period.from}
        year={year}
        taken={others}
        title={taxed ? 'Edit taxes' : 'Start'}
        onSave={work(onSave)}
        onRemove={work(onRemove)}
        onClose={onClose}
      />,
    );
  }
  // The rest is about what is taxed.
  if (!taxed) return steady(<Gone onClose={onClose} />);

  if (open.what === 'new') {
    const onAdd = async (month: string) => {
      await create((id) => startWith(id, { name: setup.name, ...rulesOf(setup) }, month));
      next.current = { from: month };
      showSaved(month);
    };
    return steady(<NewRatesForm key={key} title="New rates from a month" name={setup.name} year={year} taken={[period.from, ...others]} onAdd={work(onAdd)} onClose={onClose} />);
  }

  const onSave = async (after: TaxSetup) => {
    await change(setup.id, { taxes: rulesOf(after) });
    showSaved(savedKey(period, after, setup, open));
  };
  const shared = { setup, year, data, onSave: work(onSave), onClose };
  if (open.what === 'value') {
    const value = setup.values.find((one) => one.key === open.key);
    if (open.key !== undefined && !value) return steady(<Gone onClose={onClose} />);
    return steady(<ValueForm key={key} {...shared} value={value} title={value?.key ?? 'New shared value'} />);
  }
  const rule = setup.rules.find((one) => one.key === open.key);
  if (open.key !== undefined && !rule) return steady(<Gone onClose={onClose} />);
  return steady(<TaxForm key={key} {...shared} rule={rule} title={rule?.name ?? 'New tax'} />);
}

/** What is marked as saved: the tax or the value, which can have a new key now. */
function savedKey({ from }: Period, next: TaxSetup, before: TaxSetup, open: Extract<Open, { key?: string }>): string {
  const [now, old] = open.what === 'tax' ? [next.rules, before.rules] : [next.values, before.values];
  const at = open.key === undefined ? now.length - 1 : old.findIndex(({ key }) => key === open.key);
  // Shorter after removing.
  return now.length < old.length ? '' : `${from} ${open.what} ${now[at]?.key}`;
}
