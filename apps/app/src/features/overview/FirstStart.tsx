import { formatMoney, SETTINGS_ID, type Month, type PlanStart } from '@love/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useStore } from '../../data/StoreProvider';
import { Button, Icon, makeStyles, Press, radius, size, space, Text, useTheme } from '../../ui';
import { CURRENCY } from '../items/items';
import { canShow, stepsOf } from './steps';
import { HaveForm } from './HaveForm';
import type { PlanData } from '../plan/plan';

interface FirstStartProps {
  data: PlanData;
  /** The current month. */
  now: Month;
  onDone(): void;
}

/** Instead of the Overview until there is something to show. What the person has comes first, because everything is counted from it. */
export function FirstStart({ data, now, onDone }: FirstStartProps) {
  const styles = useStyles();
  const { wide } = useTheme();
  const store = useStore();
  const [open, setOpen] = useState(false);
  const steps = stepsOf(data);
  const { have, earn, spend } = steps;
  const save = (start: PlanStart) => store.save([{ kind: 'settings', id: SETTINGS_ID, fields: { start } }]);
  return (
    <View style={styles.middle}>
      <View style={styles.intro}>
        <Text type={wide ? 'title' : 'amount'} role="heading" aria-level={2} style={styles.centered}>
          How much free money will you have?
        </Text>
        <Text color="inkSoft" style={styles.centered}>
          Start with what you have. Then add what you earn and spend.
        </Text>
      </View>
      <View role="list" style={styles.steps}>
        <Step
          number={1}
          title="What you have now"
          detail="Your accounts and cash, without investments and savings"
          action={data.start ? formatMoney({ minor: data.start.minor, currency: CURRENCY }) : 'Enter'}
          done={have}
          onPress={() => setOpen(true)}
        />
        <Step number={2} title="What you earn" detail="Each job or client" action="Add" done={earn} locked={!have} onPress={() => router.navigate('/income')} />
        <Step number={3} title="What you spend" detail="Rent, food and the rest" action="Add" done={spend} locked={!have} onPress={() => router.navigate('/expenses')} />
      </View>
      {/* Its room is always there, so that nothing moves when it comes. */}
      <View style={styles.next}>{canShow(steps) && <Button label="See the Overview" look="text" onPress={onDone} />}</View>
      {open && <HaveForm start={data.start ?? { month: now }} onSave={save} onClose={() => setOpen(false)} />}
    </View>
  );
}

interface StepProps {
  number: number;
  title: string;
  detail: string;
  /** What pressing it does, or the amount once it is done. */
  action: string;
  done: boolean;
  /** The first step isn't done. */
  locked?: boolean;
  onPress(): void;
}

function Step({ number, title, detail, action, done, locked = false, onPress }: StepProps) {
  const styles = useStyles();
  const waits = locked && !done;
  const says = done && action === 'Add' ? 'Done' : action;
  return (
    <View role="listitem" style={number > 1 && styles.line}>
      <Press
        hover={waits ? 'none' : 'line'}
        role="button"
        aria-label={`${number}. ${title}. ${detail}. ${waits ? 'First enter what you have now' : says}`}
        disabled={waits}
        onPress={onPress}
        style={styles.step}
      >
        <View style={[styles.number, done && styles.done]}>
          {done ? (
            <Icon name="check" color="onAccent" />
          ) : (
            <Text type="bodyStrong" color={waits ? 'inkMuted' : 'ink'}>
              {number}
            </Text>
          )}
        </View>
        <View style={styles.words}>
          <Text type="bodyStrong" color={waits ? 'inkMuted' : 'ink'}>
            {title}
          </Text>
          <Text type="small" color="inkMuted">
            {detail}
          </Text>
        </View>
        {!waits && (
          <Text type="bodyStrong" color={done ? 'inkMuted' : 'accentText'}>
            {says}
          </Text>
        )}
      </Press>
    </View>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: wide ? space[28] : space[20] },
  intro: { maxWidth: 640, gap: space[8] },
  centered: { textAlign: 'center' },
  steps: { width: '100%', maxWidth: 560, backgroundColor: colors.card, borderRadius: radius.card, paddingHorizontal: wide ? space[28] : space[16], paddingVertical: wide ? space[12] : space[4] },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  step: { minHeight: 76, paddingVertical: space[16], flexDirection: 'row', alignItems: 'center', gap: space[16] },
  number: { width: 36, height: 36, borderRadius: radius.pill, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: colors.accent },
  words: { flex: 1 },
  next: { minHeight: size.control },
}));
