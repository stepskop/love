import { router } from 'expo-router';
import { View } from 'react-native';

import { Amount, Button, Card, FoldingList, ListRow, makeStyles, Progress, size, space, Text, useTheme } from '../../ui';
import { CURRENCY, nameOf } from '../items/items';
import { useFormsContext } from '../items/FormsProvider';
import { SpendingForm } from '../spending/SpendingForm';
import { describeOnce, inPeriod } from './overview';
import { firstMonthOf, type OverviewState } from './useOverview';

/** How many are shown. The others are in Expenses. */
const SHOWN = 3;

/** One-time expenses of the chosen month or year, and how much of what is left they take. */
export function OnceCard(page: OverviewState) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { period, overview, year, onEdit } = page;
  const { leave } = useFormsContext();
  if (!period) return null;
  const { period: name, oneTimeSpending: total } = period;
  const { share, text } = describeOnce(period, !wide);
  const title = (
    <Text type={wide ? 'subheading' : 'bodyStrong'} role="heading" aria-level={2} numberOfLines={1} style={styles.title}>
      One-time expenses {inPeriod(name, year, overview.shown, !wide)}
    </Text>
  );
  const amount = <Amount type={wide ? 'amount' : 'heading'} money={{ minor: total, currency: CURRENCY }} color={total > 0 ? 'loss' : 'ink'} />;
  const bar = (
    <>
      <Progress label="One-time expenses, of what is left" value={share} loss />
      <Text color="inkMuted">{text}</Text>
    </>
  );
  const add = <Button label="Add one-time expense" look="text" onPress={() => onEdit({ what: 'once' })} />;
  const more = page.once.length > SHOWN && (
    <Button label={`View ${page.once.length - SHOWN} more`} fullLabel={`View ${page.once.length - SHOWN} more in Expenses`} look="text" onPress={() => leave(() => router.navigate('/expenses'))} />
  );
  // Another month has its own lines.
  const lines = <Lines key={name} {...page} name={name} />;
  return (
    <Card tall={wide}>
      {wide ? (
        <View style={styles.columns}>
          <View style={styles.column}>
            {title}
            {amount}
            {bar}
            <View style={styles.last}>{add}</View>
          </View>
          <View style={styles.list}>
            {/* The list starts under the line of the title. */}
            <Text type="subheading" role="none" aria-hidden>
              {' '}
            </Text>
            {lines}
            <View style={styles.more}>{more}</View>
          </View>
        </View>
      ) : (
        <>
          <View style={styles.top}>
            {title}
            {amount}
          </View>
          {bar}
          <View>
            {lines}
            <View style={styles.top}>
              {add}
              {more}
            </View>
          </View>
        </>
      )}
      <Form {...page} name={name} />
    </Card>
  );
}

/** Always with room for all the lines it can have, so that nothing under them moves. */
function Lines({ once, name, saved, onEdit }: OverviewState & { name: string }) {
  const styles = useStyles();
  const shown = once.slice(0, SHOWN);
  const empty = Array.from({ length: SHOWN - shown.length }, (_, i) => shown.length + i);
  return (
    <View>
      {once.length === 0 && (
        <View style={styles.nothing}>
          <Text color="inkMuted">Nothing planned</Text>
        </View>
      )}
      <FoldingList>
        {shown.map((one) => (
          <ListRow key={one.id} name={one.name} detail={name.length === 4 ? nameOf(one.month) : undefined} arrow saved={saved === one.id} onPress={() => onEdit({ what: 'once', id: one.id })}>
            <Amount money={{ minor: one.amount.minor, currency: CURRENCY }} />
          </ListRow>
        ))}
        {empty.map((i) => (
          <View key={`empty ${i}`} aria-hidden style={styles.empty}>
            <ListRow name=" " arrow />
          </View>
        ))}
      </FoldingList>
    </View>
  );
}

function Form({ name, overview, once, start, now, year, editing, saveOnce, removeOnce, close }: OverviewState & { name: string }) {
  const form = editing?.what === 'once' ? editing : undefined;
  const item = once.find(({ id }) => id === form?.id);
  if (!form || (!item && form.id !== undefined)) return null;
  return (
    <SpendingForm
      key={item?.id ?? 'new'}
      onlyOnce
      item={item && withoutMonth(item)}
      month={firstMonthOf(name, overview.shown?.from ?? start.month)}
      year={name.length === 4 ? Number(name) : Math.max(year, Number(name.slice(0, 4)))}
      now={now}
      title={item?.name ?? 'New one-time expense'}
      onSave={(fields) => saveOnce(item?.id, fields)}
      onRemove={item && (() => removeOnce(item))}
      onClose={close}
    />
  );
}

const withoutMonth = <T extends { month: string }>({ month: _, ...item }: T) => item;

const useStyles = makeStyles(() => ({
  title: { flexShrink: 1 },
  top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', columnGap: space[12] },
  columns: { flexDirection: 'row', gap: space[32] },
  column: { flex: 1, gap: space[12] },
  list: { flex: 1 },
  /** On one line with what is under the list beside it. */
  last: { flex: 1, justifyContent: 'flex-end' },
  more: { paddingTop: space[4], minHeight: size.touch + space[4] },
  nothing: { position: 'absolute', height: size.large, justifyContent: 'center' },
  empty: { opacity: 0, pointerEvents: 'none' },
}));
