import { formatAmount, parseMoney, taxPresets, type Month, type TaxRules } from '@love/core';
import { useState } from 'react';

import { Field, Select, Text } from '../../ui';
import { FormButtons } from '../items/FormButtons';
import { FormCard } from '../items/FormCard';
import { CURRENCY } from '../items/items';
import { MonthSelect } from '../items/MonthSelect';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';
import type { SetupFormProps } from './TaxForm';
import { rulesOf } from './taxes';

type FormProps = Pick<SetupFormProps, 'onClose'>;

/** The name and the limit. Without `onRemove` the setup is in use. */
export function SetupForm({ setup, onSave, onRemove, onClose }: FormProps & Pick<SetupFormProps, 'setup' | 'onSave'> & { onRemove?(): Promise<void> }) {
  const { draft, unsaved, change } = useDraft({
    name: setup.name,
    limit: setup.yearlyIncomeLimit === undefined ? '' : formatAmount({ minor: setup.yearlyIncomeLimit, currency: CURRENCY }),
  });
  const { name, limit } = draft;
  const minor = parseMoney(limit, CURRENCY)?.minor;
  const none = limit.trim() === '';
  const right = none || (minor !== undefined && minor >= 0);
  const { busy, tried, problem, save, remove, cancel } = useSaving({
    unsaved,
    save: name.trim() !== '' && right ? () => onSave({ ...setup, name: name.trim(), yearlyIncomeLimit: none ? undefined : minor }) : undefined,
    onClose,
  });
  return (
    <FormCard title="Edit setup">
      <Field label="Setup name" value={name} onChangeText={(name) => change({ name })} error={tried && !name.trim() ? 'Enter a name' : undefined} />
      <Field
        label="Yearly income limit in Kč"
        kind="amount"
        value={limit}
        onChangeText={(limit) => change({ limit })}
        hint="Leave it empty when there is no limit."
        error={tried && !right ? 'Enter a number, such as 1 500 000, or nothing' : undefined}
      />
      {!onRemove && (
        <Text type="small" color="inkMuted">
          This setup is in use, so it can’t be removed.
        </Text>
      )}
      <FormButtons
        problem={problem}
        unsaved={unsaved}
        busy={busy}
        onSave={save}
        onCancel={cancel}
        remove="Remove this setup"
        onRemove={onRemove && (() => remove(onRemove))}
      />
    </FormCard>
  );
}

/** From when to use a setup. */
export function UseForm({ name, year, onUse, onClose }: FormProps & Pick<SetupFormProps, 'year'> & { name: string; onUse(from: Month): Promise<void> }) {
  const [from, setFrom] = useState<Month>(`${year}-01`);
  const unsaved = from !== `${year}-01`;
  const { busy, problem, save, cancel } = useSaving({ unsaved, save: () => onUse(from), onClose });
  return (
    <FormCard title={`Use ${name}`}>
      <MonthSelect label="From" value={from} year={year} onChange={setFrom} hint="Months before keep the taxes they had." />
      <FormButtons problem={problem} unsaved={unsaved} save="Use this setup" busy={busy} onSave={save} onCancel={cancel} />
    </FormCard>
  );
}

/** A copy of a template or of another setup. */
export function NewSetupForm({ setups, empty = false, onAdd, onClose }: FormProps & { setups: SetupFormProps['setup'][]; empty?: boolean; onAdd(fields: { name: string; taxes: TaxRules }): Promise<void> }) {
  const sources = [
    ...setups.map((setup) => ({ label: `${setup.name}, as you have it`, name: `${setup.name} 2`, taxes: rulesOf(setup) })),
    ...taxPresets.map(({ template }) => ({ label: `${template.name}, as it comes with Love`, name: template.name, taxes: rulesOf(template) })),
    { label: 'Nothing, I’ll add the taxes', name: '', taxes: { values: [], rules: [] } },
  ];
  const first = empty ? sources.length - 1 : 0;
  const [at, setAt] = useState(first);
  const [typed, setTyped] = useState<string>();
  const name = typed ?? sources[at]!.name;
  const unsaved = typed !== undefined || at !== first;
  const { busy, tried, problem, save, cancel } = useSaving({
    unsaved,
    save: name.trim() === '' ? undefined : () => onAdd({ name: name.trim(), taxes: sources[at]!.taxes }),
    onClose,
  });
  return (
    <FormCard title="New setup">
      <Select label="Copy from" value={String(at)} options={sources.map(({ label }, i) => ({ value: String(i), label }))} onChange={(value) => setAt(Number(value))} />
      <Field label="Setup name" value={name} onChangeText={setTyped} error={tried && !name.trim() ? 'Enter a name' : undefined} />
      <FormButtons
        problem={problem}
        unsaved={unsaved}
        save="Add setup"
        busy={busy}
        onSave={save}
        onCancel={cancel}
      />
    </FormCard>
  );
}
