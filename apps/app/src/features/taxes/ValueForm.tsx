import type { NamedValue } from '@love/core';
import { useState } from 'react';

import { Amount, Card, Field, Text } from '../../ui';
import { FormButtons } from '../items/FormButtons';
import { CURRENCY } from '../items/items';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';
import { FormulaField } from './FormulaField';
import type { SetupFormProps } from './TaxForm';
import { entriesOf, namesFor, problemIn, withValue, yearWith } from './taxes';

/** A number that several formulas use, such as profit. Without `value`, a new one. */
export function ValueForm({ setup, value, data, year, notice, onChanged, onSave, onCancel }: SetupFormProps & { value?: NamedValue }) {
  const { draft, unsaved, change, settle } = useDraft({ key: value?.key ?? '', expression: value?.expression ?? '' });
  const { key, expression } = draft;
  const { busy, tried, problem, save, remove } = useSaving(unsaved, onChanged);
  const [stuck, setStuck] = useState<string>();

  const typed = { key: key.trim(), expression: expression.trim() };
  const complete = typed.key !== '' && typed.expression !== '';
  const next = { ...setup, ...withValue(setup, value?.key, typed) };
  const wrong = complete ? problemIn(next, data, year) : undefined;

  // Works it out as if it were a yearly tax.
  const shown = { key: 'value_shown', name: '', amount: { kind: 'formula', expression: typed.key }, per: 'year', collected: 'by_you', dueDay: 1 } as const;
  const result = complete && !wrong ? entriesOf(yearWith({ ...next, rules: [shown] }, data, year).result, shown.key)[0]?.amount.minor : undefined;

  return (
    <Card title={value ? undefined : 'New shared value'}>
      <Field label="Name in formulas" kind="formula" value={key} onChangeText={(key) => change({ key })} hint="One word, such as profit." error={tried && !typed.key ? 'Enter a name' : undefined} autoFocus={!value} />
      <FormulaField
        value={expression}
        onChange={(expression) => change({ expression })}
        income="the month’s income in a monthly tax, and the whole year’s in a yearly one"
        names={namesFor(setup, { value: value?.key })}
        error={tried && !typed.expression ? 'Enter a formula, such as income * 40%' : wrong}
      />
      {result !== undefined && (
        <Text color="inkMuted">
          For the whole year {year}: <Amount money={{ minor: result, currency: CURRENCY }} />
        </Text>
      )}
      <FormButtons
        problem={problem ?? notice ?? stuck}
        busy={busy}
        onSave={() =>
          save(complete && !wrong, async () => {
            await onSave(next);
            settle();
          })
        }
        onCancel={onCancel}
        remove="Remove this value"
        onRemove={
          value &&
          (() => {
            const without = { ...setup, values: setup.values.filter((other) => other !== value) };
            const used = problemIn(without, data, year);
            setStuck(used && `A formula uses this value. ${used}`);
            if (!used) remove(() => onSave(without));
          })
        }
      />
    </Card>
  );
}
