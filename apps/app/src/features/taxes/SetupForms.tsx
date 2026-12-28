import { formatAmount, parseMoney, type Month, type TaxRules } from '@love/core';
import { useState } from 'react';

import { Card, Field, Select, Text } from '../../ui';
import { FormButtons } from '../items/FormButtons';
import { CURRENCY } from '../items/items';
import { MonthSelect } from '../items/MonthSelect';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';
import type { SetupFormProps } from './TaxForm';
import { rulesOf, TEMPLATES } from './taxes';

type FormProps = Pick<SetupFormProps, 'notice' | 'onChanged' | 'onCancel'>;

/** The name and the limit. Without `onRemove` the setup is in use. */
export function SetupForm({ setup, notice, onChanged, onSave, onCancel, onRemove }: FormProps & Pick<SetupFormProps, 'setup' | 'onSave'> & { onRemove?(): Promise<void> }) {
  const { draft, unsaved, change } = useDraft({
    name: setup.name,
    limit: setup.yearlyIncomeLimit === undefined ? '' : formatAmount({ minor: setup.yearlyIncomeLimit, currency: CURRENCY }),
  });
  const { name, limit } = draft;
  const { busy, tried, problem, save, remove } = useSaving(unsaved, onChanged);
  const minor = parseMoney(limit, CURRENCY)?.minor;
  const none = limit.trim() === '';
  const right = none || (minor !== undefined && minor >= 0);
  return (
    <Card title="Edit setup">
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
        problem={problem ?? notice}
        busy={busy}
        onSave={() => save(name.trim() !== '' && right, () => onSave({ ...setup, name: name.trim(), yearlyIncomeLimit: none ? undefined : minor }))}
        onCancel={onCancel}
        remove="Remove this setup"
        onRemove={onRemove && (() => remove(onRemove))}
      />
    </Card>
  );
}

/** From when to use a setup. */
export function UseForm({ setup, year, notice, onChanged, onCancel, onUse }: FormProps & Pick<SetupFormProps, 'setup' | 'year'> & { onUse(from: Month): Promise<void> }) {
  const [from, setFrom] = useState<Month>(`${year}-01`);
  const { busy, problem, save } = useSaving(from !== `${year}-01`, onChanged);
  return (
    <Card title={`Use ${setup.name}`}>
      <MonthSelect label="From" value={from} year={year} onChange={setFrom} hint="Months before keep the taxes they had." />
      <FormButtons problem={problem ?? notice} save="Use this setup" busy={busy} onSave={() => save(true, () => onUse(from))} onCancel={onCancel} />
    </Card>
  );
}

/** A copy of a template or of another setup. */
export function NewSetupForm({ setups, notice, onChanged, onCancel, onAdd }: FormProps & { setups: SetupFormProps['setup'][]; onAdd(fields: { name: string; taxes: TaxRules }): Promise<void> }) {
  const sources = [
    ...setups.map((setup) => ({ label: `${setup.name}, as you have it`, name: `${setup.name} 2`, taxes: rulesOf(setup) })),
    ...TEMPLATES.map(({ template }) => ({ label: `${template.name}, as it comes with Love`, name: template.name, taxes: rulesOf(template) })),
    { label: 'Nothing, I’ll add the taxes', name: '', taxes: { values: [], rules: [] } },
  ];
  const [at, setAt] = useState(0);
  const [typed, setTyped] = useState<string>();
  const { busy, tried, problem, save } = useSaving(typed !== undefined || at !== 0, onChanged);
  const name = typed ?? sources[at]!.name;
  return (
    <Card title="New setup">
      <Select label="Copy from" value={String(at)} options={sources.map(({ label }, i) => ({ value: String(i), label }))} onChange={(value) => setAt(Number(value))} />
      <Field label="Setup name" value={name} onChangeText={setTyped} error={tried && !name.trim() ? 'Enter a name' : undefined} />
      <FormButtons
        problem={problem ?? notice}
        save="Add setup"
        busy={busy}
        onSave={() => save(name.trim() !== '', () => onAdd({ name: name.trim(), taxes: sources[at]!.taxes }))}
        onCancel={onCancel}
      />
    </Card>
  );
}
