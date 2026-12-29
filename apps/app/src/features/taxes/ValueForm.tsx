import type { NamedValue } from '@love/core';
import { useState } from 'react';

import { Amount, Field, Text } from '../../ui';
import { FormWindow } from '../items/FormWindow';
import { CURRENCY } from '../items/items';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';
import { FormulaField } from './FormulaField';
import type { SetupFormProps } from './TaxForm';
import { entriesOf, namesFor, problemIn, ruleFor, withValue, yearWith } from './taxes';

/** A number that several formulas use, such as profit. Without `value`, a new one. */
export function ValueForm({ setup, value, data, year, title, onSave, onClose }: SetupFormProps & { value?: NamedValue }) {
  const { draft, unsaved, change } = useDraft({ key: value?.key ?? '', expression: value?.expression ?? '' });
  const { key, expression } = draft;
  const [stuck, setStuck] = useState<string>();

  const typed = { key: key.trim(), expression: expression.trim() };
  const complete = typed.key !== '' && typed.expression !== '';
  const next = { ...setup, ...withValue(setup, value?.key, typed) };
  const wrong = complete ? problemIn(next, data, year) : undefined;
  const form = useSaving({ unsaved, save: complete && !wrong ? () => onSave(next) : undefined, onClose });

  const shown = ruleFor(typed.key);
  const result = complete && !wrong ? entriesOf(yearWith({ ...next, rules: [shown] }, data, year).result, shown.key)[0]?.amount.minor : undefined;

  return (
    <FormWindow
      small
      title={title}
      form={form}
      problem={form.problem ?? stuck}
      remove={`Remove ${title}`}
      onRemove={
        value &&
        (() => {
          const without = { ...setup, values: setup.values.filter((other) => other !== value) };
          const used = problemIn(without, data, year);
          setStuck(used && `A formula uses this value. ${used}`);
          if (!used) void form.remove(() => onSave(without));
        })
      }
    >
      <Field label="Name in formulas" kind="formula" value={key} onChangeText={(key) => change({ key })} hint="One word, such as profit." error={form.tried && !typed.key ? 'Enter a name' : undefined} autoFocus={!value} />
      <FormulaField
        value={expression}
        onChange={(expression) => change({ expression })}
        income="the month’s income in a monthly tax, and the whole year’s in a yearly one"
        names={namesFor(setup, { value: value?.key })}
        error={form.tried && !typed.expression ? 'Enter a formula, such as income * 40%' : wrong}
      />
      {result !== undefined && (
        <Text color="inkMuted">
          For the whole year {year}: <Amount money={{ minor: result, currency: CURRENCY }} />
        </Text>
      )}
    </FormWindow>
  );
}
