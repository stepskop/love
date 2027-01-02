import { addMonths, type Month } from '@love/core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Button, Field, makeStyles, space, TabSwitch, Text } from '../../ui';
import { addAmount, changedOnly, chooseCategory, chooseRepeats, firstMonth, pastAmounts, readDraft, toDraft, type Draft, type Problems } from './draft';
import { FormWindow } from './FormWindow';
import { monthName, nameOf, type Planned } from './items';
import { MonthSelect, YEARS_AHEAD } from './MonthSelect';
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

interface ItemFormProps<E extends object> extends Omit<FormProps<Planned & E>, 'title'> {
  /** That of something new can depend on its category. */
  title: string | ((draft: Draft) => string);
  /** The saved values of what only this kind of item has, or the first ones for a new item. */
  more: E;
  /** The fields for them. `fields` is missing while something in the form is wrong. */
  children(more: E, change: (part: Partial<E>) => void, form: { fields?: Planned; repeats: Draft['repeats']; oneTime?: boolean }): ReactNode;
  /** A one-time expense can also be paid once. */
  repeats: Draft['repeats'][];
  /** The category of an expense. Missing for income, which has none. */
  oneTime?: boolean;
  /** The category can't be changed here. */
  fixed?: boolean;
  /** "Set an end, such as …", instead of a list with "No end" while there is none. */
  addEnd?: string;
  /** How something new repeats at first. */
  first?: Draft['repeats'];
  /** Under the name. */
  top?: ReactNode;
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
  const { item, year, now, paidAfter = 0, oneTime, fixed = false, first: starts = oneTime ? 'once' : 'monthly', top, month, signed, addChange, addEnd, onSave, onRemove, onClose } = props;
  const styles = useStyles();
  // The values when editing started. Only what the person changed after that is saved.
  const [before, setBefore] = useState(() => ({ item, draft: toDraft(item, year, starts, month, oneTime), more: props.more }));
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
    const draft = toDraft(item, year, undefined, undefined, oneTime);
    setBefore({ item, draft, more: props.more });
    setDraft(draft);
    setMore(props.more);
    setFolded(pastAmounts(draft, now));
  }, [item, unsaved, busy, year, now]);

  // Something new that is paid once keeps the month it arrives in when another client pays it.
  const delay = useRef(paidAfter);
  useEffect(() => {
    const moved = delay.current - paidAfter;
    delay.current = paidAfter;
    if (!item && moved !== 0) setDraft((draft) => ({ ...draft, month: addMonths(draft.month, moved) }));
  }, [item, paidAfter]);

  const change = (part: Partial<Draft>) => setDraft({ ...draft, ...part });

  const changeAmount = (index: number, part: Partial<Draft['amounts'][number]>) =>
    change({ amounts: draft.amounts.map((one, i) => (i === index ? { ...one, ...part } : one)) });

  const shown: Problems = tried ? problems : { amounts: [] };
  const once = draft.repeats === 'once';
  const amounts = once ? draft.amounts.slice(0, 1) : draft.amounts;

  const first = firstMonth(draft);
  const arrives = paidAfter > 0 && first ? `First in the bank in ${monthName(addMonths(first, paidAfter))}.` : undefined;

  const yearly = draft.repeats === 'yearly' ? `Every ${nameOf(draft.amounts[0]!.from)}.` : undefined;

  const title = typeof props.title === 'string' ? props.title : props.title(draft);
  const repeats: Draft['repeats'][] = draft.oneTime ? ['once', ...props.repeats] : props.repeats;

  return (
    <FormWindow title={title} form={form} remove={`Remove ${title}`} onRemove={onRemove && (() => form.remove(onRemove))}>
      <Field label="Name" value={draft.name} onChangeText={(name) => change({ name })} error={shown.name} autoFocus={!item} />

      {top}

      {draft.oneTime !== undefined && !fixed && (
        <View style={styles.labelled}>
          <Text color="inkMuted">Category</Text>
          <TabSwitch<'regular' | 'oneTime'>
            label="Category"
            value={draft.oneTime ? 'oneTime' : 'regular'}
            options={[{ value: 'regular', label: 'Regular' }, { value: 'oneTime', label: 'One-time' }]}
            onChange={(category) => change(chooseCategory(draft, category === 'oneTime'))}
          />
          <Text type="small" color="inkMuted">
            {draft.oneTime ? 'Once, or until a month you choose' : 'Goes on without an end'}
          </Text>
        </View>
      )}

      {repeats.length > 1 && (
        <View style={styles.labelled}>
          <Text color="inkMuted">Repeats</Text>
          <TabSwitch<Draft['repeats']>
            label="Repeats"
            value={draft.repeats}
            options={repeats.map((value) => ({ value, label: REPEATS[value] }))}
            onChange={(repeats) => change(chooseRepeats(draft, repeats))}
          />
        </View>
      )}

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
          {addEnd !== undefined && !draft.oneTime && draft.to === '' ? (
            <View style={styles.add}>
              <Button label={addEnd} look="text" onPress={() => change({ to: draft.amounts[0]!.from > now ? draft.amounts[0]!.from : now })} />
            </View>
          ) : (
            <MonthSelect label="To" none={draft.oneTime ? undefined : 'No end'} value={draft.to} year={year} ahead={YEARS_AHEAD} onChange={(to) => change({ to })} error={shown.to} />
          )}
        </>
      )}

      {props.children(more, (part) => setMore({ ...more, ...part }), { fields, repeats: draft.repeats, oneTime: draft.oneTime })}
    </FormWindow>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  labelled: { gap: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: space[12] },
  cell: { flexGrow: 1, flexBasis: wide ? '40%' : '45%' },
  earlier: { alignItems: 'flex-start', marginBottom: -space[12] },
  under: { width: '100%', alignItems: 'flex-start', marginTop: -space[12] },
  add: { alignItems: 'flex-start', marginTop: -space[12] },
}));
