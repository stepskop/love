import { uuidv7, type Edit, type Month, type Savings } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { useState } from 'react';
import { View } from 'react-native';

import { Field, Icon, makeStyles, Press, size, space, TabSwitch, Text } from '../../ui';
import { AmountRows } from '../items/AmountRows';
import { pastAmounts, startMonths, type Draft } from '../items/draft';
import { FormWindow } from '../items/FormWindow';
import { MonthsOfYear } from '../items/MonthsOfYear';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';
import { MoveFields } from './MoveFields';
import { describeMove, describePlan, isChanged, readSavings, toSavingsDraft, type NewIds, type SavingsDraft, type SavingsProblems } from './savings';

interface SavingsFormProps {
  /** Missing for new ones. */
  savings?: Savings;
  year: number;
  /** The current month. */
  now: Month;
  onSave(id: string, edits: Edit[]): Promise<void>;
  onRemove?(): Promise<void>;
  /** Opens the earlier payments. Missing without any. */
  onPayments?(): void;
  onClose(): void;
}

type Every = 'no' | Draft['repeats'];

const MODES: { value: SavingsDraft['mode']; label: string }[] = [{ value: 'move', label: 'Put in or take out' }, { value: 'set', label: 'Set the amount' }];
const EVERY: { value: Every; label: string }[] = [{ value: 'no', label: 'No' }, { value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' }, { value: 'custom', label: 'Custom' }];
const newId = () => uuidv7(Date.now(), getRandomBytes(10));
const NOTHING_WRONG: SavingsProblems = { plan: { amounts: [] } };

/** Money that is put aside: once, regularly or both. What is put in is taken off free money. */
export function SavingsForm({ savings, year, now, onSave, onRemove, onPayments, onClose }: SavingsFormProps) {
  const styles = useStyles();
  const [ids] = useState<NewIds>(() => ({ savings: newId(), move: newId(), plan: newId() }));
  const { draft, unsaved, change } = useDraft(toSavingsDraft(savings, year, now), isChanged);
  const [folded, setFolded] = useState(() => pastAmounts(draft.plan, now));
  const read = readSavings(draft, savings, ids, now);
  const { edits, problems } = read;
  const form = useSaving({
    unsaved,
    save: edits && (async () => void (edits.length > 0 && (await onSave(savings?.id ?? ids.savings, edits)))),
    onWrong: () => {
      // The mistake can be in an amount that isn't shown.
      if (problems.plan.amounts.slice(0, folded).some((one) => one.text || one.from)) setFolded(0);
    },
    onClose,
  });
  const shown = form.tried ? problems : NOTHING_WRONG;
  const { plan, regular, untilGoal } = draft;
  const changePlan = (part: Partial<Draft>) => change({ plan: { ...plan, ...part }, ...(part.to !== undefined && { untilGoal: false }) });
  const repeat = (every: Every) => {
    if (every === 'no') return change({ regular: false });
    change({ regular: true, plan: { ...plan, repeats: every, ...(every === 'custom' && { months: startMonths(plan) }) } });
  };
  const planned = describePlan(draft, read, savings, now);
  return (
    <FormWindow small title={savings?.name ?? 'New savings'} form={form} save={savings ? 'Save' : 'Add'} remove="Remove these savings" onRemove={onRemove && (() => void form.remove(onRemove))}>
      {savings && <TabSwitch label="What to change" value={draft.mode} options={MODES} onChange={(mode) => change({ mode })} />}
      {savings && draft.mode === 'move' && (
        <MoveFields
          amount={draft.move}
          out={draft.out}
          month={draft.month}
          year={year}
          problem={problems.move}
          text={describeMove(draft, read.after, now)}
          onChange={({ amount = draft.move, out = draft.out, month = draft.month }) => change({ move: amount, out, month })}
        />
      )}
      {savings && draft.mode === 'set' && (
        <Field label="Saved now, in Kč" kind="amount" value={draft.have} onChangeText={(have) => change({ have })} hint="For interest or a mistake. Free money stays as it is." error={shown.have} />
      )}
      <Field label="Name" value={draft.name} onChangeText={(name) => change({ name })} error={shown.name} autoFocus={!savings} />
      {!savings && <Field label="Already saved, in Kč" kind="amount" placeholder="0" value={draft.have} onChangeText={(have) => change({ have })} hint="What is there today. Free money stays as it is." error={shown.have} />}
      <Field label="Goal in Kč (optional)" kind="amount" value={draft.goal} onChangeText={(goal) => change({ goal })} error={shown.goal} />
      <View style={styles.group}>
        <Text color="inkMuted">Put in regularly</Text>
        <TabSwitch<Every> label="Put in regularly" value={regular ? plan.repeats : 'no'} options={EVERY} onChange={repeat} />
      </View>
      {regular && (
        <>
          {plan.repeats === 'custom' && <MonthsOfYear value={plan.months} onChange={(months) => changePlan({ months })} error={shown.plan.months} />}
          <AmountRows
            draft={plan}
            change={changePlan}
            problems={shown.plan}
            year={year}
            folded={folded}
            onUnfold={() => setFolded(0)}
            addChange="Add a change in the amount"
            otherEnd={draft.goal.trim() === '' ? undefined : { label: 'When the goal is reached', on: untilGoal && plan.to === '', onChoose: () => change({ untilGoal: true, plan: { ...plan, to: '' } }) }}
          />
        </>
      )}
      {planned !== '' && (
        <Text type="small" role="status" color="inkMuted">
          {planned}
        </Text>
      )}
      {savings && onPayments && (
        <Press hover="line" role="button" onPress={() => form.leave(onPayments)} style={styles.payments}>
          <Text type="bodyStrong" style={styles.name}>
            Earlier payments
          </Text>
          <Text color="inkMuted">{String(savings.moves.length)}</Text>
          <Icon name="forward" color="inkMuted" />
        </Press>
      )}
    </FormWindow>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  group: { gap: 6 },
  payments: { flexDirection: 'row', alignItems: 'center', gap: space[12], minHeight: size.control, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  name: { flex: 1 },
}));
