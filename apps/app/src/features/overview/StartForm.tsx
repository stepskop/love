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
  onSave(start: PlanStart): Promise<void>;
  onClose(): void;
}

/** What free money starts from. */
export function StartForm({ start, year, onSave, onClose }: StartFormProps) {
  const styles = useStyles();
  const { draft, unsaved, change } = useDraft({ text: formatAmount({ minor: start.minor, currency: CURRENCY }), month: start.month });
  const minor = parseMoney(draft.text, CURRENCY)?.minor;
  const { busy, tried, problem, save, cancel } = useSaving({ unsaved, save: minor === undefined ? undefined : () => onSave({ month: draft.month, minor }), onClose });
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
      <FormButtons problem={problem} unsaved={unsaved} busy={busy} onSave={save} onCancel={cancel} />
    </View>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  form: { gap: space[20] },
  fields: { flexDirection: wide ? 'row' : 'column', gap: space[12] },
  field: wide ? { flex: 1 } : {},
}));
