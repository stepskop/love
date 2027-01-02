import { formatAmount, parseMoney, type Month, type PlanStart } from '@love/core';

import { Field } from '../../ui';
import { FormWindow } from '../items/FormWindow';
import { CURRENCY, monthName } from '../items/items';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';

interface HaveFormProps {
  /** Without an amount until it is filled in. */
  start: { month: Month; minor?: number };
  onSave(start: PlanStart): Promise<void>;
  onClose(): void;
}

/** What free money is counted from. Later it is changed with a correction of any month. */
export function HaveForm({ start: { month, minor: saved }, onSave, onClose }: HaveFormProps) {
  const { draft, unsaved, change } = useDraft({ text: saved === undefined ? '' : formatAmount({ minor: saved, currency: CURRENCY }) });
  const minor = parseMoney(draft.text, CURRENCY)?.minor;
  const form = useSaving({ unsaved, save: minor === undefined ? undefined : () => onSave({ month, minor }), onClose });
  return (
    <FormWindow small title="What you have now" form={form}>
      <Field
        label={`What you had on 1 ${monthName(month)}, in Kč`}
        kind="signed"
        placeholder="0"
        value={draft.text}
        onChangeText={(text) => change({ text })}
        hint="Accounts and cash, without investments and savings. Enter 0 if you start from nothing, or a minus for a debt."
        error={form.tried && minor === undefined ? 'Enter a number, such as 72 369,50' : undefined}
      />
    </FormWindow>
  );
}
