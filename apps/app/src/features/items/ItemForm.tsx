import type { Month } from '@love/core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Field, makeStyles, TabSwitch, Text } from '../../ui';
import { AmountRows } from './AmountRows';
import { changedOnly, pastAmounts, readDraft, startMonths, toDraft, type Draft, type Problems } from './draft';
import { FormWindow } from './FormWindow';
import type { Planned } from './items';
import { MonthsOfYear } from './MonthsOfYear';
import { useSaving } from './useSaving';

/** What the page gives to every form. */
export interface FormProps<T> {
  /** Missing for a new one. */
  item?: T;
  year: number;
  /** The current month. */
  now: Month;
  title: string;
  /** Gets only what was changed, and everything for a new item. */
  onSave(fields: Partial<T>): Promise<void>;
  onRemove?(): Promise<void>;
  /** After saving, removing and leaving it. */
  onClose(): void;
}

interface ItemFormProps<E extends object> extends FormProps<Planned & E> {
  /** The saved values of what only this kind of item has, or the first ones for a new item. */
  more: E;
  /** The fields for them. `fields` is missing while something in the form is wrong. */
  children(more: E, change: (part: Partial<E>) => void, form: { fields?: Planned; repeats: Draft['repeats'] }): ReactNode;
  repeats: Draft['repeats'][];
  /** How a new item repeats. */
  start?: Draft['repeats'];
  /** The first choice for something new that happens once. */
  month?: Month;
  /** Allows a minus, and says what it is for. */
  signed?: string;
  /** "Add a change, such as a raise" */
  addChange: string;
  /** How many months later the bank has it. */
  paidAfter?: number;
}

const REPEATS: Record<Draft['repeats'], string> = { monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly', custom: 'Custom', once: 'Once', other: 'Other' };

const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);

/** The form of an amount that repeats and can change. */
export function ItemForm<E extends object>(props: ItemFormProps<E>) {
  const { item, year, now, paidAfter = 0, title, repeats, start, month, signed, addChange, onSave, onRemove, onClose } = props;
  const styles = useStyles();
  // The values when editing started. Only what the person changed after that is saved.
  const [before, setBefore] = useState(() => ({ item, draft: toDraft(item, year, start, month), more: props.more }));
  const [draft, setDraft] = useState(before.draft);
  const [more, setMore] = useState(before.more);
  const [folded, setFolded] = useState(() => pastAmounts(draft, now));
  const unsaved = !same(draft, before.draft) || !same(more, before.more);

  const { fields, problems } = readDraft(draft, { item: before.item, signed: signed !== undefined });
  const form = useSaving({
    unsaved,
    save:
      fields &&
      (async () => {
        const changes = changedOnly<Planned & E>({ ...fields, ...more }, before.item);
        if (Object.keys(changes).length > 0) await onSave(changes);
      }),
    onWrong: () => {
      // The mistake can be in an amount that isn't shown.
      if (problems.amounts.slice(0, folded).some((one) => one.text || one.from)) setFolded(0);
    },
    onClose,
  });

  const { busy, tried } = form;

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

  const change = (part: Partial<Draft>) => setDraft({ ...draft, ...part });

  const shown: Problems = tried ? problems : { amounts: [] };

  return (
    <FormWindow title={title} form={form} remove={`Remove ${title}`} onRemove={onRemove && (() => form.remove(onRemove))}>
      <Field label="Name" value={draft.name} onChangeText={(name) => change({ name })} error={shown.name} autoFocus={!item} />

      {repeats.length > 1 && (
        <View style={styles.labelled}>
          <Text color="inkMuted">Repeats</Text>
          <TabSwitch<Draft['repeats']>
            label="Repeats"
            value={draft.repeats}
            options={repeats.map((value) => ({ value, label: REPEATS[value] }))}
            onChange={(repeats) => change({ repeats, ...(repeats === 'custom' && { months: startMonths(draft) }) })}
          />
        </View>
      )}

      {draft.repeats === 'custom' && <MonthsOfYear value={draft.months} onChange={(months) => change({ months })} error={shown.months} />}

      <AmountRows draft={draft} change={change} problems={shown} year={year} folded={folded} onUnfold={() => setFolded(0)} addChange={addChange} signed={signed} paidAfter={paidAfter} />

      {props.children(more, (part) => setMore({ ...more, ...part }), { fields, repeats: draft.repeats })}
    </FormWindow>
  );
}

const useStyles = makeStyles(() => ({
  labelled: { gap: 6 },
}));
