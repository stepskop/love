import { useState } from 'react';

import { Field, Select } from '../../ui';
import { FormButtons } from '../items/FormButtons';
import { FormCard } from '../items/FormCard';
import { useSaving } from '../items/useSaving';
import type { StreamFields } from './IncomeProvider';
import { delayName, DELAYS, type Stream } from './income';

interface StreamFormProps {
  /** Missing for a new one. */
  stream?: Stream;
  onSave(fields: StreamFields): Promise<void>;
  onRemove?(): Promise<void>;
  onClose(): void;
}

export function StreamForm({ stream, onSave, onRemove, onClose }: StreamFormProps) {
  const [name, setName] = useState(stream?.name ?? '');
  const [paidAfter, setPaidAfter] = useState(stream?.paidAfter ?? 0);
  const unsaved = name !== (stream?.name ?? '') || paidAfter !== (stream?.paidAfter ?? 0);
  // Only what was changed, so that an edit from another device to the other one is kept.
  const fields = { ...(name.trim() !== stream?.name && { name: name.trim() }), ...(paidAfter !== stream?.paidAfter && { paidAfter }) };
  const { busy, tried, problem, save, remove, cancel } = useSaving({ unsaved, save: name.trim() === '' ? undefined : () => onSave(fields), onClose });

  return (
    <FormCard title={stream ? 'Edit stream' : 'New stream'}>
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
      <FormButtons problem={problem} unsaved={unsaved} busy={busy} onSave={save} onCancel={cancel} remove="Remove with its items" onRemove={onRemove && (() => remove(onRemove))} />
    </FormCard>
  );
}
