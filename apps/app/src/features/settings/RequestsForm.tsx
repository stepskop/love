import { useState } from 'react';

import { Field } from '../../ui';
import { FormWindow } from '../items/FormWindow';
import { formatCount } from '../items/items';
import { useSaving } from '../items/useSaving';

function readCount(text: string): number | undefined {
  const digits = text.replace(/\s/g, '');
  return /^\d{1,9}$/.test(digits) && Number(digits) > 0 ? Number(digits) : undefined;
}

/** Fakturoid doesn't say how many requests a plan allows. */
export function RequestsForm({ most, onSave, onClose }: { most: number; onSave(most: number): Promise<void>; onClose(): void }) {
  const [typed, setTyped] = useState(formatCount(most));
  const count = readCount(typed);
  const form = useSaving({ unsaved: typed !== formatCount(most), save: count === undefined ? undefined : () => onSave(count), onClose });
  return (
    <FormWindow small title="Fakturoid requests" form={form}>
      <Field
        label="Requests a month"
        kind="amount"
        value={typed}
        onChangeText={setTyped}
        hint="Your Fakturoid plan says how many you have. Love counts its own and shows them in Invoices."
        error={form.tried && count === undefined ? 'Enter a number, such as 1 500' : undefined}
        autoFocus
        onSubmit={form.save}
      />
    </FormWindow>
  );
}
