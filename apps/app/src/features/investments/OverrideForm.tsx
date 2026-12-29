import { effectOf, formatMoney, type AutoInvest, type Month, type Override } from '@love/core';
import { View } from 'react-native';

import { today } from '../../data/today';
import { Field, makeStyles, radius, Select, space, TabSwitch, Text } from '../../ui';
import { FormWindow } from '../items/FormWindow';
import { monthName } from '../items/items';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';
import { monthOfDate } from './investments';
import { effectLines, monthsFor, overlapping, overrideName, toOverride, toOverrideDraft, type OverrideDraft } from './overrides';

interface OverrideFormProps {
  plan: AutoInvest;
  /** Missing for a new one. */
  override?: Override;
  /** The first month that free money is counted from. */
  first: Month;
  /** What the portfolio is worth today. */
  value: number;
  onSave(override: Override): Promise<void>;
  onRemove?(): Promise<void>;
  onClose(): void;
}

const KINDS: { value: OverrideDraft['kind']; label: string }[] = [{ value: 'pause', label: 'Pause' }, { value: 'other', label: 'Another amount' }];

/** Another amount in some months, or none. */
export function OverrideForm({ plan, override, first, value, onSave, onRemove, onClose }: OverrideFormProps) {
  const styles = useStyles();
  const day = today();
  const now = day.slice(0, 7);
  const { currency, monthly, until } = plan;
  const { draft, unsaved, change } = useDraft(toOverrideDraft(override, plan, first, now));
  const { kind, from, to } = draft;
  const others = (plan.overrides ?? []).filter((one) => one.from !== override?.from);
  const { override: next, problems } = toOverride(draft, currency, others);
  const form = useSaving({ unsaved, save: next && (() => onSave(next)), onClose });
  const name = override ? overrideName(override) : 'New override';
  const sign = formatMoney({ minor: 0, currency }).replace(/[\d\s]/g, '');
  const months = monthsFor(first, now, from, to).map((month) => ({ value: month, label: monthName(month) }));
  const other = next && overlapping(next, others);
  const effect = next && effectLines(effectOf({ ...plan, overrides: others }, next, first, value, day), kind === 'pause', currency);
  return (
    <FormWindow small title={name} form={form} remove={`Remove ${name}`} onRemove={onRemove && (() => void form.remove(onRemove))}>
      <TabSwitch label="In these months" value={kind} options={KINDS} onChange={(kind) => change({ kind })} />
      {kind === 'other' && (
        <Field
          label={`Every month, ${sign}`}
          kind="amount"
          value={draft.monthly}
          onChangeText={(monthly) => change({ monthly })}
          hint={`Instead of the usual ${formatMoney({ minor: monthly, currency })}.`}
          error={form.tried ? problems.monthly : undefined}
        />
      )}
      <View style={styles.months}>
        <View style={styles.month}>
          {/* A last month before it would only be a mistake. */}
          <Select label="From" value={from} options={months} onChange={(from) => change({ from, to: to !== '' && to < from ? from : to })} error={problems.from} />
        </View>
        <View style={styles.month}>
          <Select<Month | ''> label="To" value={to} options={[{ value: '', label: 'No end' }, ...months]} onChange={(to) => change({ to })} error={problems.to} />
        </View>
      </View>
      {other && (
        <Text type="small" color="inkMuted">
          This overlaps with “{overrideName(other)}”. In the months they share, the one that starts later is used.
        </Text>
      )}
      {effect && (
        <View style={styles.effect}>
          <Line name={effect.payments[0]}>{effect.payments[1]}</Line>
          <Line name="Free money">{effect.freeMoney}</Line>
          {effect.projected && (
            <Line name={`Projected value in ${monthOfDate(until)}`} detail={effect.projected.total}>
              {effect.projected.change}
            </Line>
          )}
        </View>
      )}
    </FormWindow>
  );
}

function Line({ name, detail, children }: { name: string; detail?: string; children: string }) {
  const styles = useStyles();
  return (
    <View style={styles.line}>
      <Text style={styles.name}>{name}</Text>
      <View style={styles.right}>
        <Text type="bodyStrong">{children}</Text>
        {detail !== undefined && (
          <Text type="small" color="inkMuted">
            {detail}
          </Text>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  months: { flexDirection: 'row', alignItems: 'flex-start', gap: space[12] },
  month: { flex: 1 },
  effect: { gap: space[12], padding: space[16], borderRadius: radius.field, backgroundColor: colors.page },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: space[16] },
  name: { flexShrink: 1 },
  right: { alignItems: 'flex-end', flexShrink: 0 },
}));
