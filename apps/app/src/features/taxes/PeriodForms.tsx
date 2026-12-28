import { addMonths, formatAmount, parseMoney, type Month, type TaxSetup } from '@love/core';
import { useState } from 'react';

import { Field, Text } from '../../ui';
import { FormWindow } from '../items/FormWindow';
import { CURRENCY, monthName } from '../items/items';
import { MonthSelect } from '../items/MonthSelect';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';
import type { SetupFormProps } from './TaxForm';

type FormProps = Pick<SetupFormProps, 'title' | 'onClose'>;

const takenIn = (month: Month) => `Your taxes already change in ${monthName(month)}. Change that one, or choose another month.`;

interface StartFormProps extends FormProps {
  /** Missing when the period has no taxes, so there is only the month. */
  setup?: TaxSetup;
  from: Month;
  year: number;
  /** Months in which other taxes start. */
  taken: Month[];
  onSave(from: Month, setup: TaxSetup | undefined): Promise<void>;
  onRemove(): Promise<void>;
}

/** The name, the yearly limit, and from when the taxes are used. */
export function StartForm({ setup, from: start, year, taken, title, onSave, onRemove, onClose }: StartFormProps) {
  const { yearlyIncomeLimit } = setup ?? {};
  const { draft, unsaved, change } = useDraft({
    name: setup?.name ?? '',
    limit: yearlyIncomeLimit === undefined ? '' : formatAmount({ minor: yearlyIncomeLimit, currency: CURRENCY }),
    from: start,
  });
  const { name, limit, from } = draft;
  const none = limit.trim() === '';
  const minor = parseMoney(limit, CURRENCY)?.minor;
  const wrong = {
    name: setup && name.trim() === '' ? 'Enter a name' : undefined,
    limit: !none && (minor === undefined || minor < 0) ? 'Enter a number, such as 1 500 000, or nothing' : undefined,
    from: taken.includes(from) ? takenIn(from) : undefined,
  };
  const right = Object.values(wrong).every((one) => one === undefined);
  const next = setup && { ...setup, name: name.trim(), yearlyIncomeLimit: none ? undefined : minor };
  const form = useSaving({ unsaved, save: right ? () => onSave(from, next) : undefined, onClose });
  return (
    <FormWindow small title={title} form={form} remove={setup ? 'Remove these taxes' : 'Remove this period'} onRemove={() => form.remove(onRemove)}>
      {setup && (
        <>
          <Field label="Name" value={name} onChangeText={(name) => change({ name })} error={form.tried ? wrong.name : undefined} />
          <Field
            label="Yearly income limit in Kč"
            kind="amount"
            value={limit}
            onChangeText={(limit) => change({ limit })}
            hint="Leave it empty when there is no limit."
            error={form.tried ? wrong.limit : undefined}
          />
        </>
      )}
      <MonthSelect label="From" value={from} year={year} onChange={(from) => change({ from })} hint="Months before keep the taxes they had." error={wrong.from} />
    </FormWindow>
  );
}

/** A copy of the taxes that starts later, such as for the rates of a new year. */
export function NewRatesForm({ name, year, taken, title, onAdd, onClose }: FormProps & { name: string; year: number; taken: Month[]; onAdd(from: Month): Promise<void> }) {
  const [first] = useState<Month>(() => {
    let month: Month = `${year + 1}-01`;
    while (taken.includes(month)) month = addMonths(month, 1);
    return month;
  });
  const [from, setFrom] = useState(first);
  const clash = taken.includes(from);
  const unsaved = from !== first;
  const form = useSaving({ unsaved, save: clash ? undefined : () => onAdd(from), onClose });
  return (
    <FormWindow small title={title} form={form} save="Add new rates">
      <Text color="inkSoft">It starts as a copy of {name}. Then change only the numbers that are new.</Text>
      <MonthSelect label="From" value={from} year={year} onChange={setFrom} hint="Months before keep the taxes they had." error={clash ? takenIn(from) : undefined} />
    </FormWindow>
  );
}
