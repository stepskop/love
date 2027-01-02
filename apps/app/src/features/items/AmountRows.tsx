import { addMonths, type Month } from '@love/core';
import { View } from 'react-native';

import { Button, Field, makeStyles, Select, space, type Option } from '../../ui';
import { addAmount, firstMonth, type Draft, type Problems } from './draft';
import { monthName, nameOf } from './items';
import { monthOptions, MonthSelect, YEARS_AHEAD } from './MonthSelect';

interface AmountRowsProps {
  draft: Draft;
  change(part: Partial<Draft>): void;
  /** Shown only after Save was pressed. */
  problems: Problems;
  year: number;
  /** How many amounts at the beginning aren't shown, because they are over. From `pastAmounts` when the form opened, so that none disappears while it is edited. */
  folded: number;
  onUnfold(): void;
  /** "Add a change, such as a raise" */
  addChange: string;
  /** Allows a minus, and says what it is for. */
  signed?: string;
  /** How many months later the bank has it. */
  paidAfter?: number;
  /** One that has to end. */
  oneTime?: boolean;
  /** "Set an end, such as …", instead of a list with "No end" while there is none. It starts with this month, or the first one. */
  addEnd?: { label: string; from: Month };
  /** Another end than a month or none, before them in the list. */
  otherEnd?: { label: string; on: boolean; onChoose(): void };
}

const OTHER = 'other';

/** The amounts of something that repeats: how much, from when, and until when. */
export function AmountRows({ draft, change, problems, year, folded: over, onUnfold, addChange, signed, paidAfter = 0, oneTime, addEnd, otherEnd }: AmountRowsProps) {
  const styles = useStyles();
  const once = draft.repeats === 'once';
  const amounts = once ? draft.amounts.slice(0, 1) : draft.amounts;
  const folded = once ? 0 : over;

  const changeAmount = (index: number, part: Partial<Draft['amounts'][number]>) =>
    change({ amounts: draft.amounts.map((one, i) => (i === index ? { ...one, ...part } : one)) });

  const first = firstMonth(draft);
  const arrives = paidAfter > 0 && first ? `First in the bank in ${monthName(addMonths(first, paidAfter))}.` : undefined;
  const yearly = draft.repeats === 'yearly' ? `Every ${nameOf(draft.amounts[0]!.from)}.` : undefined;

  return (
    <>
      {folded > 0 && (
        <View style={styles.earlier}>
          <Button label={`Show earlier amounts (${folded})`} look="text" onPress={() => onUnfold()} />
        </View>
      )}
      {amounts.map(({ text, from }, i) => i < folded ? null : (
        <View key={i} style={styles.row}>
          <View style={styles.cell}>
            <Field
              label={i === 0 ? 'Amount in Kč' : 'New amount in Kč'}
              kind={signed === undefined ? 'amount' : 'signed'}
              value={text}
              onChangeText={(text) => changeAmount(i, { text })}
              hint={i === 0 ? signed : undefined}
              error={problems.amounts[i]?.text}
            />
          </View>
          <View style={styles.cell}>
            {once ? (
              <MonthSelect label="Month" value={draft.month} year={year} onChange={(month) => change({ month })} hint={arrives?.replace('First in', 'In')} />
            ) : (
              <MonthSelect label="From" value={from} year={year} onChange={(from) => changeAmount(i, { from })} hint={i === 0 ? (arrives ?? yearly) : undefined} error={problems.amounts[i]?.from} />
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
          <To draft={draft} change={change} year={year} error={problems.to} oneTime={oneTime} addEnd={addEnd} otherEnd={otherEnd} />
        </>
      )}
    </>
  );
}

function To({ draft, change, year, error, oneTime = false, addEnd, otherEnd }: Pick<AmountRowsProps, 'draft' | 'change' | 'year' | 'oneTime' | 'addEnd' | 'otherEnd'> & { error?: string }) {
  const styles = useStyles();
  if (addEnd && !oneTime && draft.to === '') {
    const first = draft.amounts[0]!.from;
    return (
      <View style={styles.add}>
        <Button label={addEnd.label} look="text" onPress={() => change({ to: first > addEnd.from ? first : addEnd.from })} />
      </View>
    );
  }
  if (!otherEnd) return <MonthSelect label="To" none={oneTime ? undefined : 'No end'} value={draft.to} year={year} ahead={YEARS_AHEAD} onChange={(to) => change({ to })} error={error} />;
  const options: Option<string>[] = [{ value: OTHER, label: otherEnd.label }, { value: '', label: 'No end' }, ...monthOptions(draft.to, year, YEARS_AHEAD)];
  return <Select label="To" value={otherEnd.on ? OTHER : draft.to} options={options} onChange={(to) => (to === OTHER ? otherEnd.onChoose() : change({ to }))} error={error} />;
}

const useStyles = makeStyles(({ wide }) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: space[12] },
  cell: { flexGrow: 1, flexBasis: wide ? '40%' : '45%' },
  earlier: { alignItems: 'flex-start', marginBottom: -space[12] },
  under: { width: '100%', alignItems: 'flex-start', marginTop: -space[12] },
  add: { alignItems: 'flex-start', marginTop: -space[12] },
}));
