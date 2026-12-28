import { basePay, type IncomeItem } from '@love/core';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { messageOf } from '../../data/StoreProvider';
import { Amount, Button, Card, Checkbox, Field, makeStyles, Select, size, space, TabSwitch, Text, useTheme } from '../../ui';
import { changedOnly, readDraft, toDraft, valueNames, type Draft, type ItemFields } from './draft';
import { CURRENCY, eachTime, monthName, monthsOf, yearOfItem, type Stream } from './income';
import { Preview } from './Preview';

interface ItemFormProps {
  stream: Stream;
  /** Missing for a new one. */
  item?: IncomeItem;
  year: number;
  /** A sentence about why another item can't be opened yet. */
  notice?: string;
  onChanged(unsaved: boolean): void;
  onSave(fields: Partial<ItemFields>): Promise<void>;
  onCancel(): void;
  onRemove?(): Promise<void>;
}

const same = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);

export function ItemForm({ stream, item, year, notice, onChanged, onSave, onCancel, onRemove }: ItemFormProps) {
  const styles = useStyles();
  const { wide } = useTheme();
  // The values when editing started. Only what the person changed after that is saved.
  const [before, setBefore] = useState(() => ({ item, draft: toDraft(item, year) }));
  const [draft, setDraft] = useState(before.draft);
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const unsaved = !same(draft, before.draft);
  useEffect(() => onChanged(unsaved), [unsaved]);

  // An edit from another device shows up here, unless this person is in the middle of their own.
  const seen = useRef(item);
  useEffect(() => {
    if (unsaved || !item || busy || seen.current === item) return;
    seen.current = item;
    const draft = toDraft(item, year);
    setBefore({ item, draft });
    setDraft(draft);
  }, [item, unsaved, busy, year]);

  const change = (part: Partial<Draft>) => {
    setDraft({ ...draft, ...part });
    setProblem(undefined);
  };

  const { fields, problems } = readDraft(draft, before.item, year);
  // Calculated as if it was saved already, so that a mistake in the formula shows at once.
  const next = { id: item?.id ?? 'new', ...(fields ?? { name: '', amount: { kind: 'fixed' as const, minor: 0 }, schedule: { kind: 'once' as const, month: `${year}-01` }, reachesBank: true }) };
  const planned = { ...stream, items: [...stream.items.filter((one) => one.id !== next.id), next] };
  const once = eachTime(planned, next, year);
  const months = yearOfItem(planned, next, year);
  const wrongFormula = fields && (once.problem ?? months.problem)?.problem;
  const base = basePay(stream, draft.repeats === 'once' ? draft.month : `${year}-01`);

  const run = async (action: () => Promise<void>, failed: string) => {
    setBusy(true);
    try {
      await action();
      setProblem(undefined);
    } catch (error) {
      setProblem(`${failed} ${messageOf(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    setTried(true);
    if (!fields || wrongFormula) return;
    void run(async () => {
      const changes = changedOnly(fields, before.item);
      if (Object.keys(changes).length > 0) await onSave(changes);
      setBefore({ item: next, draft });
      setTried(false);
    }, 'This was not saved.');
  };

  const shown = tried ? problems : { percents: {} as Record<string, string> };
  const names = draft.kind === 'formula' ? valueNames(draft.expression) : [];
  const twoYears = [...monthsOf(year), ...monthsOf(year + 1)];
  const choices = twoYears.includes(draft.month) ? twoYears : [draft.month, ...twoYears];

  const nameField = <Field label="Name" value={draft.name} onChangeText={(name) => change({ name })} error={shown.name} autoFocus={!item} />;
  const total = (
    <View style={wide && styles.totalWide}>
      <Text color="inkMuted">Each time</Text>
      {fields && once.value !== undefined ? (
        <Amount type="amount" money={{ minor: once.value, currency: CURRENCY }} />
      ) : (
        <Text type="amount" color="inkMuted" aria-label="Not known yet">
          –
        </Text>
      )}
    </View>
  );

  return (
    <Card>
      {wide ? (
        <View style={styles.top}>
          <View style={styles.grow}>{nameField}</View>
          {total}
        </View>
      ) : (
        <>
          {total}
          {nameField}
        </>
      )}

      <View style={styles.labelled}>
        <Text color="inkMuted">Amount</Text>
        <TabSwitch
          label="Amount"
          value={draft.kind}
          options={[
            { value: 'fixed', label: 'Fixed' },
            { value: 'formula', label: 'Formula' },
          ]}
          onChange={(kind) => change({ kind })}
        />
      </View>

      {draft.kind === 'fixed' ? (
        <Field
          label="Amount in Kč"
          kind="signed"
          value={draft.fixed}
          onChangeText={(fixed) => change({ fixed })}
          hint="Start with a minus for a deduction, such as an unpaid week."
          error={shown.fixed}
        />
      ) : (
        <>
          <Field
            label="Formula"
            kind="formula"
            value={draft.expression}
            onChangeText={(expression) => change({ expression })}
            hint="Use + − * / and brackets. base is the fixed monthly pay that reaches your bank. Any other name gets a percent below."
            error={wrongFormula ?? shown.expression}
          />
          <View style={styles.values}>
            <View style={[styles.value, styles.base]}>
              <Text color="inkMuted">base</Text>
              <View style={styles.baseAmount}>
                <Amount money={{ minor: base, currency: CURRENCY }} />
              </View>
            </View>
            {names.map((name) => (
              <View key={name} style={styles.value}>
                <Field
                  label={`${name} %`}
                  kind="amount"
                  value={draft.percents[name] ?? ''}
                  onChangeText={(percent) => change({ percents: { ...draft.percents, [name]: percent } })}
                  error={shown.percents[name]}
                />
              </View>
            ))}
          </View>
        </>
      )}

      <View style={styles.labelled}>
        <Text color="inkMuted">Repeats</Text>
        <TabSwitch<Draft['repeats']>
          label="Repeats"
          value={draft.repeats}
          options={[
            { value: 'monthly', label: 'Monthly' },
            { value: 'quarterly', label: 'Quarterly' },
            { value: 'once', label: 'Once' },
          ]}
          onChange={(repeats) => change({ repeats })}
        />
      </View>
      {draft.repeats === 'once' && (
        <Select
          label="Paid in"
          value={draft.month}
          options={choices.map((month) => ({ value: month, label: monthName(month) }))}
          onChange={(month) => change({ month })}
        />
      )}

      <Checkbox
        label="Reaches my bank account"
        explanation="Turn off for items that are only on the invoice, like office rental."
        checked={draft.reachesBank}
        onChange={(reachesBank) => change({ reachesBank })}
      />

      {fields && months.value && <Preview year={year} amounts={months.value} />}

      {(problem ?? notice) !== undefined && (
        <Text role="alert" color="loss">
          {problem ?? notice}
        </Text>
      )}
      <View style={styles.buttons}>
        <Button label="Save" look="main" disabled={busy} onPress={save} />
        <Button
          label="Cancel"
          disabled={busy}
          onPress={() => {
            setDraft(before.draft);
            setTried(false);
            setProblem(undefined);
            onCancel();
          }}
        />
        {onRemove && <Button label="Remove" look="remove" disabled={busy} onPress={() => void run(onRemove, 'This was not removed.')} />}
      </View>
    </Card>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  top: { flexDirection: 'row', gap: space[20], alignItems: 'flex-end' },
  grow: { flex: 1 },
  totalWide: { alignItems: 'flex-end', minWidth: 140 },
  labelled: { gap: 6 },
  values: { flexDirection: 'row', flexWrap: 'wrap', gap: space[12] },
  value: { flexGrow: 1, flexBasis: wide ? '30%' : '45%' },
  base: { gap: 6 },
  baseAmount: { minHeight: size.touch, justifyContent: 'center' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[12] },
}));
