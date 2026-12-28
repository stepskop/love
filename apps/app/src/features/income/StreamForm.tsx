import { useState } from 'react';

import { Card, Field, Select } from '../../ui';
import { FormButtons } from '../items/FormButtons';
import { useSaving } from '../items/useSaving';
import type { StreamFields } from './IncomeProvider';
import { delayName, DELAYS, type Stream } from './income';

interface StreamFormProps {
  /** Missing for a new one. */
  stream?: Stream;
  notice?: string;
  onChanged(unsaved: boolean): void;
  onSave(fields: StreamFields): Promise<void>;
  onCancel(): void;
  onRemove?(): Promise<void>;
}

export function StreamForm({ stream, notice, onChanged, onSave, onCancel, onRemove }: StreamFormProps) {
  const [name, setName] = useState(stream?.name ?? '');
  const [paidAfter, setPaidAfter] = useState(stream?.paidAfter ?? 0);
  const unsaved = name !== (stream?.name ?? '') || paidAfter !== (stream?.paidAfter ?? 0);
  const { busy, tried, problem, save: run, remove } = useSaving(unsaved, onChanged);

  const save = () => {
    // Only what was changed, so that an edit from another device to the other one is kept.
    const fields = { ...(name.trim() !== stream?.name && { name: name.trim() }), ...(paidAfter !== stream?.paidAfter && { paidAfter }) };
    run(name.trim() !== '', () => onSave(fields));
  };

  return (
    <Card title={stream ? 'Edit stream' : 'New stream'}>
      <Field
        label="Name"
        value={name}
        onChangeText={setName}
        hint="A client or a job. Its pay, bonuses and deductions are items inside it."
        error={tried && !name.trim() ? 'Enter a name' : undefined}
        autoFocus={!stream}
        onSubmit={save}
      />
      <Select
        label="Money arrives"
        value={String(paidAfter)}
        options={[...DELAYS.keys(), ...(paidAfter < DELAYS.length ? [] : [paidAfter])].map((months) => ({ value: String(months), label: delayName(months) }))}
        onChange={(value) => setPaidAfter(Number(value))}
        hint="Counted from the month of the invoice. Free money and taxes use the month the money arrives."
      />
      <FormButtons problem={problem ?? notice} busy={busy} onSave={save} onCancel={onCancel} remove="Remove with its items" onRemove={onRemove && (() => remove(onRemove))} />
    </Card>
  );
}
