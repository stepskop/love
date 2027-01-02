import type { Savings } from '@love/core';
import { useRef } from 'react';
import { View } from 'react-native';

import { Amount, Button, Card, FoldingList, Icon, makeStyles, Press, Progress, Saved, size, space, Text, useTheme, type SendAway } from '../../ui';
import { Gone, OverPage } from '../items/FormWindow';
import { CURRENCY } from '../items/items';
import type { OverviewState } from '../overview/useOverview';
import { describeSavings } from './savings';
import { SavingsForm } from './SavingsForm';

/** How many are on the card. All of them are in the list behind the arrow. */
const SHOWN = 3;
const TITLE = 'Savings';

/** Money that is put aside. It isn't a part of free money, and it is what there is today in every month. */
export function SavingsCard(page: OverviewState) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { data, now, onEdit } = page;
  const all = data.savings ?? [];
  const total = all.reduce((sum, savings) => sum + describeSavings(savings, now).saved, 0);
  const title = (
    <Text type={wide ? 'subheading' : 'bodyStrong'} role="heading" aria-level={2}>
      {TITLE}
    </Text>
  );
  const heading = all.length === 0 ? title : (
    <Press hover="none" role="button" aria-label="View all savings" onPress={() => onEdit({ what: 'savings' })} style={styles.all}>
      {title}
      <Icon name="forward" color="inkMuted" />
    </Press>
  );
  const amount = <Amount type={wide ? 'amount' : 'heading'} money={{ minor: total, currency: CURRENCY }} />;
  const nothing = (
    <View>
      <Text color="inkMuted">Nothing put aside yet. What you add here is not counted in free money.</Text>
      <Button label="New savings" look="text" onPress={() => onEdit({ what: 'saving' })} />
    </View>
  );
  const few = all.slice(0, SHOWN).map((savings) => <Item key={savings.id} savings={savings} page={page} onPress={() => onEdit({ what: 'saving', id: savings.id })} />);
  return (
    <Card>
      {all.length === 0 ? (
        <>
          {heading}
          {nothing}
        </>
      ) : wide ? (
        <View style={styles.columns}>
          <View style={styles.total}>
            {heading}
            {amount}
          </View>
          <View style={styles.few}>
            {few.map((item) => (
              <View key={item.key} style={styles.one}>
                {item}
              </View>
            ))}
          </View>
        </View>
      ) : (
        <View>
          <View style={styles.top}>
            {heading}
            {amount}
          </View>
          {few}
        </View>
      )}
      <Open {...page} />
    </Card>
  );
}

function Item({ savings, page: { now, saved: justSaved }, line = false, onPress }: { savings: Savings; page: Pick<OverviewState, 'now' | 'saved'>; /** With a line under it on a wide screen too. */ line?: boolean; onPress(): void }) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { saved, share, text } = describeSavings(savings, now);
  return (
    <Press hover="line" role="button" onPress={onPress} style={[styles.item, (line || !wide) && styles.line]}>
      <View style={styles.names}>
        <Text type="bodyStrong" numberOfLines={1} style={styles.name}>
          {savings.name}
        </Text>
        {justSaved === savings.id && <Saved />}
        <Amount money={{ minor: saved, currency: CURRENCY }} />
        <Icon name="forward" color="inkMuted" />
      </View>
      {share !== undefined && <Progress label={`${savings.name}, of the goal`} value={share} />}
      <Text type="small" color="inkMuted" numberOfLines={1}>
        {text}
      </Text>
    </Press>
  );
}

/** What is open over the page: the list of all savings, or the form of one. */
function Open({ data, editing, now, year, saved, onEdit, close, saveSavings, removeSavings }: OverviewState) {
  const sendAway = useRef<SendAway>(undefined);
  // Its form is still there while it closes.
  const removed = useRef<Savings>(undefined);
  const all = data.savings ?? [];
  if (!editing) removed.current = undefined;
  if (editing?.what === 'savings') {
    // An iPhone opens the form only after the list is gone.
    const open = (id?: string) => {
      const go = () => onEdit({ what: 'saving', ...(id !== undefined && { id }), fromList: true });
      if (sendAway.current) sendAway.current(go);
      else go();
    };
    return (
      <OverPage small title={TITLE} footer={<Button label="New savings" look="text" onPress={() => open()} />} sendAway={sendAway} onClose={() => (sendAway.current ? sendAway.current(close) : close())}>
        <FoldingList>
          {all.map((savings) => (
            <Item key={savings.id} line savings={savings} page={{ now, saved }} onPress={() => open(savings.id)} />
          ))}
        </FoldingList>
      </OverPage>
    );
  }
  if (editing?.what !== 'saving') return null;
  const { id, fromList } = editing;
  const savings = all.find((one) => one.id === id) ?? (removed.current?.id === id ? removed.current : undefined);
  // "Undo" is on the page, under the list.
  const back = () => (fromList && !removed.current ? onEdit({ what: 'savings' }) : close());
  if (id !== undefined && !savings) return <Gone onClose={close} />;
  return (
    <SavingsForm
      key={id ?? 'new'}
      savings={savings}
      year={year}
      now={now}
      onSave={saveSavings}
      onRemove={
        savings &&
        (async () => {
          removed.current = savings;
          try {
            await removeSavings(savings);
          } catch (reason) {
            removed.current = undefined;
            throw reason;
          }
        })
      }
      onClose={back}
    />
  );
}

const useStyles = makeStyles(({ colors }) => ({
  // As high as a finger needs, without moving what is around it.
  all: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space[8], minHeight: size.touch, marginVertical: -space[8], paddingRight: space[12] },
  columns: { flexDirection: 'row', gap: space[32] },
  total: { width: 260, gap: space[8] },
  few: { flex: 1, flexDirection: 'row', gap: space[32] },
  one: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: space[12] },
  item: { gap: space[8], minHeight: size.touch },
  line: { paddingVertical: space[14], borderBottomWidth: 1, borderBottomColor: colors.line },
  names: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  name: { flex: 1 },
}));
