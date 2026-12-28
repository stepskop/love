import { addMonths, type Month } from '@love/core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { messageOf } from '../../data/StoreProvider';
import { Button, Field, makeStyles, Select, space, TabSwitch, Text } from '../../ui';
import { addAmount, changedOnly, firstMonth, pastAmounts, readDraft, startMonths, toDraft, type Draft, type Problems } from './draft';
import { monthName, monthsOf, nameOf, type Planned } from './items';
import { MonthsOfYear } from './MonthsOfYear';

/** What the page gives to every form. */
export interface FormProps<T> {
  /** Missing for a new one. */
  item?: T;
  year: number;
  /** The current month. */
  now: Month;
  /** A sentence about why another item can't be opened yet. */
  notice?: string;
  onChanged(unsaved: boolean): void;
  /** Gets only what was changed, and everything for a new item. */
  onSave(fields: Partial<T>): Promise<void>;
  onCancel(): void;
  onRemove?(): Promise<void>;
}

interface ItemFormProps<E extends object> extends FormProps<Planned & E> {
  /** The saved values of what only this kind of item has, or the first ones for a new item. */
  more: E;
  /** The fields for them. `fields` is missing while something in the form is wrong. */
  children(more: E, change: (part: Partial<E>) => void, form: { fields?: Planned; repeats: Draft['repeats'] }): ReactNode;
  repeats: Draft['repeats'][];
  /** How a new item repeats. */
  start?: Draft['repeats'];
  /** Allows a minus, and says what it is for. */
  signed?: string;
  /** "Add a change, such as a raise" */
  addChange: string;
  /** How many months later the bank has it. */
  paidAfter?: number;
}

const REPEATS: Record<Draft['repeats'], string> = { monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly', custom: 'Custom', once: 'Once', other: 'Other' };

const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);

/** An amount that repeats and can change. The page puts it in a card. */
export function ItemForm<E extends object>(props: ItemFormProps<E>) {
  const { item, year, now, paidAfter = 0, notice, repeats, start, signed, addChange, onChanged, onSave, onCancel, onRemove } = props;
  const styles = useStyles();
  // The values when editing started. Only what the person changed after that is saved.
  const [before, setBefore] = useState(() => ({ item, draft: toDraft(item, year, start), more: props.more }));
  const [draft, setDraft] = useState(before.draft);
  const [more, setMore] = useState(before.more);
  const [folded, setFolded] = useState(() => pastAmounts(draft, now));
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const unsaved = !same(draft, before.draft) || !same(more, before.more);
  useEffect(() => onChanged(unsaved), [unsaved]);

  // An edit from another device shows up here, unless this person is in the middle of their own.
  const seen = useRef(item);
  useEffect(() => {
    if (unsaved || !item || busy || seen.current === item) return;
    seen.current = item;
    const draft = toDraft(item, year);
    setBefore({ item, draft, more: props.more });
    setDraft(draft);
    setMore(props.more);
    setFolded(pastAmounts(draft, now));
  }, [item, unsaved, busy, year, now]);

  const change = (part: Partial<Draft>) => {
    setDraft({ ...draft, ...part });
    setProblem(undefined);
  };

  const changeAmount = (index: number, part: Partial<Draft['amounts'][number]>) =>
    change({ amounts: draft.amounts.map((one, i) => (i === index ? { ...one, ...part } : one)) });

  const { fields, problems } = readDraft(draft, { item: before.item, signed: signed !== undefined });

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
    if (!fields) {
      // The mistake can be in an amount that isn't shown.
      if (problems.amounts.slice(0, folded).some((one) => one.text || one.from)) setFolded(0);
      return;
    }
    void run(async () => {
      const all: Planned & E = { ...fields, ...more };
      const changes = changedOnly(all, before.item);
      if (Object.keys(changes).length > 0) await onSave(changes);
      setBefore({ item: all, draft, more });
      setTried(false);
    }, 'This was not saved.');
  };

  const shown: Problems = tried ? problems : { amounts: [] };
  const once = draft.repeats === 'once';
  const amounts = once ? draft.amounts.slice(0, 1) : draft.amounts;

  const first = firstMonth(draft);
  const arrives = paidAfter > 0 && first ? `First in the bank in ${monthName(addMonths(first, paidAfter))}.` : undefined;

  const yearly = draft.repeats === 'yearly' ? `Every ${nameOf(draft.amounts[0]!.from)}.` : undefined;

  return (
    <View style={styles.form}>
      <Field label="Name" value={draft.name} onChangeText={(name) => change({ name })} error={shown.name} autoFocus={!item} />

      <View style={styles.labelled}>
        <Text color="inkMuted">Repeats</Text>
        <TabSwitch<Draft['repeats']>
          label="Repeats"
          value={draft.repeats}
          options={repeats.map((value) => ({ value, label: REPEATS[value] }))}
          onChange={(repeats) => change({ repeats, ...(repeats === 'custom' && { months: startMonths(draft) }) })}
        />
      </View>

      {draft.repeats === 'custom' && <MonthsOfYear value={draft.months} onChange={(months) => change({ months })} error={shown.months} />}

      {!once && folded > 0 && (
        <View style={styles.earlier}>
          <Button label={`Show earlier amounts (${folded})`} look="text" onPress={() => setFolded(0)} />
        </View>
      )}
      {amounts.map(({ text, from }, i) => i < (once ? 0 : folded) ? null : (
        <View key={i} style={styles.row}>
          <View style={styles.cell}>
            <Field
              label={i === 0 ? 'Amount in Kč' : 'New amount in Kč'}
              kind={signed === undefined ? 'amount' : 'signed'}
              value={text}
              onChangeText={(text) => changeAmount(i, { text })}
              hint={i === 0 ? signed : undefined}
              error={shown.amounts[i]?.text}
            />
          </View>
          <View style={styles.cell}>
            {once ? (
              <MonthSelect label="Month" value={draft.month} year={year} onChange={(month) => change({ month })} hint={arrives?.replace('First in', 'In')} />
            ) : (
              <MonthSelect label="From" value={from} year={year} onChange={(from) => changeAmount(i, { from })} hint={i === 0 ? (arrives ?? yearly) : undefined} error={shown.amounts[i]?.from} />
            )}
          </View>
          {i > 0 && (
            <View style={styles.under}>
              <Button label="Remove this change" look="text" onPress={() => change({ amounts: draft.amounts.filter((_, at) => at !== i) })} />
            </View>
          )}
        </View>
      ))}
      {!once && (
        <>
          <View style={styles.add}>
            <Button label={addChange} look="text" onPress={() => change({ amounts: addAmount(draft) })} />
          </View>
          <MonthSelect label="To" none="No end" value={draft.to} year={year} onChange={(to) => change({ to })} error={shown.to} />
        </>
      )}

      {props.children(more, (part) => {
        setMore({ ...more, ...part });
        setProblem(undefined);
      }, { fields, repeats: draft.repeats })}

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
            setMore(before.more);
            setTried(false);
            setProblem(undefined);
            onCancel();
          }}
        />
        {onRemove && <Button label="Remove" look="remove" disabled={busy} onPress={() => void run(onRemove, 'This was not removed.')} />}
      </View>
    </View>
  );
}

interface MonthSelectProps<T> {
  label: string;
  value: T;
  /** The planned year. The list also has the one before and the next. */
  year: number;
  /** For no month at all. */
  none?: string;
  hint?: string;
  error?: string;
  onChange(value: T): void;
}

function MonthSelect<T extends Month | ''>({ label, value, year, none, hint, error, onChange }: MonthSelectProps<T>) {
  const months = new Set([...monthsOf(year - 1), ...monthsOf(year), ...monthsOf(year + 1), ...(value ? [value as Month] : [])]);
  const options = [...months].sort().map((month) => ({ value: month as T, label: monthName(month) }));
  return <Select label={label} value={value} options={none === undefined ? options : [{ value: '' as T, label: none }, ...options]} onChange={onChange} hint={hint} error={error} />;
}

const useStyles = makeStyles(({ wide }) => ({
  form: { gap: space[20] },
  labelled: { gap: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: space[12] },
  cell: { flexGrow: 1, flexBasis: wide ? '40%' : '45%' },
  earlier: { alignItems: 'flex-start', marginBottom: -space[12] },
  under: { width: '100%', alignItems: 'flex-start', marginTop: -space[12] },
  add: { alignItems: 'flex-start', marginTop: -space[12] },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[12] },
}));
