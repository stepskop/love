import { formatAmount, formatMoney, type Month } from '@love/core';
import { View } from 'react-native';

import { Checkbox, Field, makeStyles, radius, Select, space, Text } from '../../ui';
import { FormWindow } from '../items/FormWindow';
import { CURRENCY, monthName, monthsOf, nameOf } from '../items/items';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';
import { attempt, type PlanData } from '../plan/plan';
import { movedOf, partFor, postponedOf, withMove, yearOfTaxes, type Invoice, type InvoicePart, type Move } from './taxes';

const money = (minor: number) => formatMoney({ minor, currency: CURRENCY });

interface PostponeFormProps {
  invoice: Invoice;
  data: PlanData;
  year: number;
  onSave(move: Move): Promise<void>;
  onClose(): void;
}

/** Which parts of an invoice are postponed, how much of each, and to when. */
export function PostponeForm({ invoice, data, year, onSave, onClose }: PostponeFormProps) {
  const styles = useStyles();
  const { name, plannedFor, parts } = invoice;
  const { state, to: [saved] } = postponedOf(invoice);
  const { draft, unsaved, change } = useDraft({
    to: saved ?? (`${year + 1}-01` as Month),
    // When nothing is postponed yet, the whole invoice is a good start.
    on: parts.filter(({ moved }) => state === 'none' || moved).map(({ itemId }) => itemId),
    amounts: Object.fromEntries(parts.map((part) => [part.itemId, formatAmount({ minor: movedOf(part) || part.minor, currency: CURRENCY })])),
  });
  const { to, on, amounts } = draft;

  // A deduction moves whole or not at all.
  const partOf = ({ itemId, minor }: InvoicePart) => (minor < 0 ? 'all' : partFor(amounts[itemId] ?? '', minor));
  const moving = parts.filter(({ itemId }) => on.includes(itemId));
  const complete = moving.every((part) => partOf(part) !== undefined);
  const move: Move = { to, parts: new Map(moving.map((part) => [part.itemId, partOf(part) ?? 'all'])) };
  const form = useSaving({ unsaved, save: complete ? () => onSave(move) : undefined, onClose });

  const later = [...monthsOf(year), ...monthsOf(year + 1)].filter((month) => month > plannedFor);
  const months = later.includes(to) ? later : [...later, to].sort();
  const { limit, leftToLimit = 0 } = (complete && attempt(() => yearOfTaxes(withMove(data, invoice, move), year)).result?.last) || {};

  return (
    <FormWindow small title={`${name}, ${nameOf(plannedFor)}`} form={form} remove="Don’t postpone it" onRemove={state === 'none' ? undefined : () => form.remove(() => onSave({ parts: new Map(), to }))}>
      <View role="group" aria-label="What to postpone">
        <Text color="inkMuted">What to postpone</Text>
        {parts.map((part, i) => {
          const { itemId, minor } = part;
          const checked = on.includes(itemId);
          return (
            <View key={itemId} style={[styles.part, i > 0 && styles.next]}>
              <View style={styles.name}>
                <Checkbox label={part.name} detail={money(minor)} checked={checked} onChange={(checked) => change({ on: checked ? [...on, itemId] : on.filter((one) => one !== itemId) })} />
              </View>
              {checked && minor > 0 && (
                <View style={styles.amount}>
                  <View style={styles.field}>
                    <Field
                      hideLabel
                      label={`${part.name}, how much in Kč`}
                      kind="amount"
                      align="right"
                      value={amounts[itemId] ?? ''}
                      onChangeText={(text) => change({ amounts: { ...amounts, [itemId]: text } })}
                      error={partOf(part) === undefined ? 'Enter a number above 0' : undefined}
                    />
                  </View>
                  <Text color="inkMuted">Kč</Text>
                </View>
              )}
            </View>
          );
        })}
      </View>
      <Select label="Paid in" value={to} options={months.map((month) => ({ value: month, label: monthName(month) }))} onChange={(to) => change({ to })} />
      {limit !== undefined && (
        <View style={styles.after}>
          <Text color="inkSoft">{year} income after this</Text>
          <Text type="bodyStrong" color={leftToLimit < 0 ? 'loss' : 'profit'}>
            {money(Math.abs(leftToLimit))} {leftToLimit < 0 ? 'over' : 'below'} the limit
          </Text>
        </View>
      )}
    </FormWindow>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  part: { flexDirection: 'row', alignItems: 'center', gap: space[12], minHeight: 64, paddingVertical: space[8] },
  next: { borderTopWidth: 1, borderTopColor: colors.line },
  name: { flex: 1 },
  amount: { flexDirection: 'row', alignItems: 'baseline', gap: space[8] },
  field: { width: 120 },
  after: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space[16], padding: space[16], borderRadius: radius.field, backgroundColor: colors.page },
}));
