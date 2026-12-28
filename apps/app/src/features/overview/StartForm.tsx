import { formatAmount, parseMoney, type PlanStart } from '@love/core';
import { View } from 'react-native';

import { Field, makeStyles, space } from '../../ui';
import { FormButtons } from '../items/FormButtons';
import { CURRENCY } from '../items/items';
import { MonthSelect } from '../items/MonthSelect';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';

interface StartFormProps {
  start: PlanStart;
  year: number;
  notice?: string;
  onChanged(unsaved: boolean): void;
  onSave(start: PlanStart): Promise<void>;
  onCancel(): void;
}

/** What free money starts from. */
export function StartForm({ start, year, notice, onChanged, onSave, onCancel }: StartFormProps) {
  const styles = useStyles();
  const { draft, unsaved, change } = useDraft({ text: formatAmount({ minor: start.minor, currency: CURRENCY }), month: start.month });
  const { busy, tried, problem, save } = useSaving(unsaved, onChanged);
  const minor = parseMoney(draft.text, CURRENCY)?.minor;
  return (
    <View style={styles.form}>
      <View style={styles.fields}>
        <View style={styles.field}>
          <Field
            label="What you have in Kč"
            kind="signed"
            value={draft.text}
            onChangeText={(text) => change({ text })}
            hint="Without your investments. A minus is for a debt."
            error={tried && minor === undefined ? 'Enter a number, such as 72 369,50' : undefined}
          />
        </View>
        <View style={styles.field}>
          <MonthSelect label="At the beginning of" value={draft.month} year={year} onChange={(month) => change({ month })} hint="Earlier months aren’t counted." />
        </View>
      </View>
      <FormButtons problem={problem ?? notice} busy={busy} onSave={() => save(minor !== undefined, () => onSave({ month: draft.month, minor: minor! }))} onCancel={onCancel} />
    </View>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  form: { gap: space[20] },
  fields: { flexDirection: wide ? 'row' : 'column', gap: space[12] },
  field: wide ? { flex: 1 } : {},
}));
