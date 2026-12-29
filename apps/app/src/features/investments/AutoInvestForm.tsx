import type { Portfolio } from '@love/connections';
import { averageReturn, formatMoney, type AutoInvest } from '@love/core';
import { View } from 'react-native';

import { today } from '../../data/today';
import { Button, Field, Icon, makeStyles, Press, radius, size, space, Text } from '../../ui';
import { FormWindow } from '../items/FormWindow';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';
import { AverageReturn } from './AutoInvest';
import { addLine, toAutoInvest, toAutoInvestDraft, totalOf, type AutoInvestDraft } from './investments';

interface AutoInvestFormProps {
  plan?: AutoInvest;
  portfolio: Portfolio;
  onSave(plan: AutoInvest): Promise<void>;
  onClose(): void;
}

export function AutoInvestForm({ plan, portfolio, onSave, onClose }: AutoInvestFormProps) {
  const styles = useStyles();
  const { currency } = portfolio;
  const { draft, unsaved, change } = useDraft(toAutoInvestDraft(plan, portfolio));
  const { split } = draft;
  const { plan: next, problems } = toAutoInvest(draft, currency, today());
  const form = useSaving({ unsaved, save: next && (() => onSave(next)), onClose });
  const shown = form.tried ? problems : { split: [] };
  const total = totalOf(split);
  const sign = formatMoney({ minor: 0, currency }).replace(/[\d\s]/g, '');
  const changeLine = (index: number, part: Partial<AutoInvestDraft['split'][number]>) => change({ split: split.map((line, i) => (i === index ? { ...line, ...part } : line)) });
  // It doesn't need the rest of the form.
  const lines = toAutoInvest({ monthly: '1', goal: '1', day: '1', until: '1.1.2050', split }, currency, '2000-01-01').plan?.split;
  return (
    <FormWindow title="AutoInvest" form={form}>
      <View style={styles.fields}>
        <View style={styles.half}>
          <Field label={`Every month, ${sign}`} kind="amount" value={draft.monthly} onChangeText={(monthly) => change({ monthly })} error={shown.monthly} autoFocus={!plan} />
        </View>
        <View style={styles.half}>
          <Field label="Day of the month" kind="amount" value={draft.day} onChangeText={(day) => change({ day })} error={shown.day} />
        </View>
        <View style={styles.half}>
          <Field label={`Goal, ${sign}`} kind="amount" value={draft.goal} onChangeText={(goal) => change({ goal })} error={shown.goal} />
        </View>
        <View style={styles.half}>
          <Field label="Goal date" kind="signed" value={draft.until} onChangeText={(until) => change({ until })} placeholder="8.4.2038" error={shown.until} />
        </View>
      </View>
      <View style={styles.split}>
        <View style={styles.line} aria-hidden>
          <Text color="inkMuted" style={styles.name}>Instrument</Text>
          <Text color="inkMuted" style={styles.number}>Split, %</Text>
          <Text color="inkMuted" style={styles.number}>Return, %</Text>
          <View style={styles.remove} />
        </View>
        {split.map(({ name, share, yearlyReturn }, i) => {
          const wrong = shown.split[i] ?? {};
          const which = name.trim() || `instrument ${i + 1}`;
          return (
            <View key={i} style={styles.line}>
              <View style={styles.name}>
                <Field hideLabel label={`Instrument ${i + 1}`} value={name} onChangeText={(name) => changeLine(i, { name })} error={wrong.name} />
              </View>
              <View style={styles.number}>
                <Field hideLabel label={`Split of ${which}, %`} kind="amount" align="right" value={share} onChangeText={(share) => changeLine(i, { share })} error={wrong.share} />
              </View>
              <View style={styles.number}>
                <Field hideLabel label={`5-year return of ${which}, %`} kind="signed" align="right" value={yearlyReturn} onChangeText={(yearlyReturn) => changeLine(i, { yearlyReturn })} error={wrong.yearlyReturn} />
              </View>
              <View style={styles.remove}>{split.length > 1 && (
                <Press hover="shade" role="button" aria-label={`Remove ${which}`} onPress={() => change({ split: split.filter((_, at) => at !== i) })} style={styles.cross}>
                  <Icon name="close" color="inkMuted" />
                </Press>
              )}</View>
            </View>
          );
        })}
        <View style={styles.under}>
          <Button label="Add instrument" look="text" onPress={() => change({ split: addLine(split) })} />
          <Text type="bodyStrong" color={total === 100 ? 'inkMuted' : form.tried ? 'loss' : 'inkSoft'} role={form.tried && total !== 100 ? 'alert' : undefined}>
            {total === 100 ? '100% in total' : `${total}% in total, should be 100%`}
          </Text>
        </View>
        <Text type="small" color="inkMuted">
          The return is the average for one year over the last 5 years, in {currency}. Many funds show it in their fact sheet.
        </Text>
      </View>
      <AverageReturn rate={lines && averageReturn(lines)} />
    </FormWindow>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: space[14] },
  half: { flexGrow: 1, flexBasis: '45%' },
  split: { gap: space[8] },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: space[8] },
  name: { flex: 1 },
  number: { width: wide ? 84 : 72 },
  remove: { width: size.touch },
  cross: { height: size.control, alignItems: 'center', justifyContent: 'center', borderRadius: radius.field },
  under: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space[12] },
}));
