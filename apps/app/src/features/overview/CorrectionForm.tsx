import { formatMoney, type CorrectionAmount } from '@love/core';

import { Field, TabSwitch, Text } from '../../ui';
import { FormWindow } from '../items/FormWindow';
import { CURRENCY } from '../items/items';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';
import { describeCorrection, toCorrection, toCorrectionDraft, type Before, type CorrectionDraft } from './corrections';

interface CorrectionFormProps {
  /** "April", or "April 2026" */
  month: string;
  /** What is saved. Missing for a new one. */
  correction?: CorrectionAmount;
  /** At the end of the month now. */
  freeMoney: number;
  before: Before;
  /** Free money at the end of the month with this correction. */
  endWith(amount: CorrectionAmount): number;
  onSave(amount: CorrectionAmount): Promise<void>;
  onRemove?(): Promise<void>;
  onClose(): void;
}

const KINDS: { value: CorrectionDraft['kind']; label: string }[] = [{ value: 'set', label: 'Set free money' }, { value: 'by', label: 'Spent more or less' }];

/** What really happened in a month, when it isn't what the plan says. */
export function CorrectionForm({ month, correction, freeMoney, before, endWith, onSave, onRemove, onClose }: CorrectionFormProps) {
  const { draft, unsaved, change } = useDraft(toCorrectionDraft(correction, freeMoney));
  const { kind, set, by, minus } = draft;
  const { amount, problem } = toCorrection(draft);
  const form = useSaving({ unsaved, save: amount && (() => onSave(amount)), onClose });
  const error = form.tried ? problem : undefined;
  const title = `Correction in ${month}`;
  return (
    <FormWindow small title={title} form={form} remove={`Remove the correction in ${month}`} onRemove={onRemove && (() => void form.remove(onRemove))}>
      <TabSwitch label="What to correct" value={kind} options={KINDS} onChange={(kind) => change({ kind })} />
      {kind === 'set' ? (
        <Field
          key="set"
          label={`Free money at the end of ${month}, in Kč`}
          kind="signed"
          value={set}
          onChangeText={(set) => change({ set })}
          hint={`${before.back ? 'Counted back' : 'Planned'}: ${formatMoney({ minor: before.planned, currency: CURRENCY })}. Without your investments and savings.`}
          error={error}
        />
      ) : (
        <Field
          key="by"
          label={`Compared with the plan for ${month}, in Kč`}
          kind="amount"
          value={by}
          onChangeText={(by) => change({ by })}
          sign={{ minus, onChange: (minus, by) => change({ minus, by }), labels: { minus: 'Minus, you spent more', plus: 'Plus, you spent less' } }}
          hint="Minus if you spent more, plus if you spent less."
          error={error}
        />
      )}
      {/* As tall without a text, so that the form doesn't move while typing. */}
      <Text type="bodyStrong" role="status">
        {amount ? describeCorrection(amount, endWith(amount), before, month) : ' '}
      </Text>
    </FormWindow>
  );
}
