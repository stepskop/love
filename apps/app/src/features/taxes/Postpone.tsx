import { addMonths, formatAmount, formatMoney, type Month } from '@love/core';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Checkbox, Field, makeStyles, Saved, Select, space, Text } from '../../ui';
import { CURRENCY, monthName, monthsOf, nameOf } from '../items/items';
import { useFormsContext } from '../items/FormsProvider';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';
import type { PlanData } from '../plan/plan';
import { partFor, toPostpone, type Payment } from './taxes';
import { useTaxes } from './TaxesProvider';

/** Moves payments to a later month, to stay below the limit. Saved at once, because a tick brings it back. */
export function Postpone({ data, year }: { data: PlanData; year: number }) {
  const [unfolded, setUnfolded] = useState(false);
  const payments = toPostpone(data, year);
  const shown = unfolded ? payments : payments.filter(({ late }) => late);
  const hidden = payments.length - shown.length;
  return (
    <Card>
      <View>
        <Text type="heading">Postpone income</Text>
        <Text color="inkMuted">
          Move all or part of a payment to a later month. Only amounts paid in {year + 1} leave this year’s total.
        </Text>
      </View>
      {payments.length === 0 && <Text color="inkSoft">No income is planned for {year}.</Text>}
      <View>
        {hidden > 0 && <Button label={`Show earlier months (${hidden})`} look="text" onPress={() => setUnfolded(true)} />}
        {shown.map((payment) => (
          <Row key={`${payment.itemId} ${payment.month}`} payment={payment} year={year} />
        ))}
      </View>
    </Card>
  );
}

function Row({ payment, year }: { payment: Payment; year: number }) {
  const styles = useStyles();
  const { postpone, bringBack } = useTaxes();
  const { itemId, month, plannedFor, name, minor, moved } = payment;
  const whole = moved === undefined || moved.part === 'all' || moved.part >= minor ? minor : moved.part;
  const { draft, unsaved, change, settle, reset } = useDraft({ text: formatAmount({ minor: whole, currency: CURRENCY }) });
  const part = partFor(draft.text, minor);
  const { saved, showSaved } = useFormsContext();
  const key = `${itemId} ${month}`;
  const { busy, problem, save, cancel, now } = useSaving({
    unsaved: moved !== undefined && unsaved,
    save: moved && part !== undefined ? () => postpone(moved.id, { part }) : undefined,
    onClose: (kept) => {
      if (!kept) return reset();
      settle();
      showSaved(key);
    },
  });
  const later = [...monthsOf(year), ...monthsOf(year + 1)].filter((one) => one > plannedFor);
  const months = moved && !later.includes(moved.to) ? [...later, moved.to].sort() : later;
  const next: Month = plannedFor < `${year}-12` ? `${year + 1}-01` : addMonths(plannedFor, 1);

  return (
    <View style={styles.row}>
      <View style={styles.payment}>
        <Checkbox
          label={name}
          detail={`${formatMoney({ minor, currency: CURRENCY })}, planned for ${nameOf(plannedFor)}`}
          checked={moved !== undefined}
          disabled={busy}
          onChange={(on) => now(() => (on ? postpone(undefined, { itemId, month, part: 'all', to: next }) : bringBack(moved!.id)))}
        />
      </View>
      {moved && (
        <View style={styles.fields}>
          <View style={styles.field}>
            <Field label="Move, Kč" kind="amount" value={draft.text} onChangeText={(text) => change({ text })} error={part === undefined ? 'Enter a number above 0' : undefined} />
          </View>
          <View style={styles.field}>
            <Select
              label="To"
              value={moved.to}
              options={months.map((one) => ({ value: one, label: monthName(one) }))}
              onChange={(to) => now(() => postpone(moved.id, { to }))}
            />
          </View>
        </View>
      )}
      {moved && (unsaved || saved === key) && (
        <View style={styles.save}>
          {unsaved ? (
            <>
              <Button label="Save amount" look="main" disabled={busy || part === undefined} onPress={save} />
              <Button label="Cancel" disabled={busy} onPress={cancel} />
            </>
          ) : (
            <Saved />
          )}
        </View>
      )}
      {problem !== undefined && (
        <View style={styles.save}>
          <Text role="alert" color="loss">
            {problem}
          </Text>
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  row: {
    flexDirection: wide ? 'row' : 'column',
    flexWrap: wide ? 'wrap' : 'nowrap',
    alignItems: wide ? 'center' : 'stretch',
    gap: space[12],
    paddingVertical: space[12],
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  payment: wide ? { flex: 1 } : {},
  fields: { flexDirection: 'row', alignItems: 'flex-start', gap: space[12] },
  field: wide ? { width: 180 } : { flex: 1 },
  save: { width: '100%', flexDirection: 'row', gap: space[12], justifyContent: wide ? 'flex-end' : 'flex-start' },
}));
