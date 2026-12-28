import { formatMoney } from '@love/core';
import { Pressable, View } from 'react-native';

import { Amount, Button, Card, Icon, ListRow, makeStyles, radius, size, space, Text, useTheme } from '../../ui';
import { CURRENCY, nameOf } from '../items/items';
import { SpendingForm } from '../spending/SpendingForm';
import { firstMonthOf, type OverviewState } from './useOverview';
import { periodName } from './overview';

/** Where the money of the chosen month or year goes. */
export function Period(page: OverviewState) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { overview, period, year, onPick } = page;
  if (!period) return null;
  const { periods } = overview;
  const name = periodName(period.period, year);
  const at = periods.indexOf(period);
  const { invoiced, invoiceOnly, withheld, toBank, taxes, regularSpending, oneTimeSpending, investing, added } = period;
  const line = (label: string, minor: number, strong = false) => (
    <View style={styles.line}>
      <Text type={strong ? 'bodyStrong' : 'body'}>{label}</Text>
      <Text type={strong ? 'bodyStrong' : 'body'}>{formatMoney({ minor, currency: CURRENCY })}</Text>
    </View>
  );
  return (
    <Card tall={wide} title={wide ? `Where ${name} goes` : undefined}>
      {!wide && (
        <View style={styles.move}>
          <Arrow to={periods[at - 1]?.period} name="back" year={year} onPick={onPick} />
          <Text type="heading">{name}</Text>
          <Arrow to={periods[at + 1]?.period} name="forward" year={year} onPick={onPick} />
        </View>
      )}
      <View>
        {line('Invoiced', invoiced)}
        {invoiceOnly !== 0 && line('On the invoice only', -invoiceOnly)}
        {withheld !== 0 && line('Taxes your employer takes', -withheld)}
        {line('Reaches your bank', toBank, true)}
        {line('Taxes', -taxes)}
        {line('Regular spending', -regularSpending)}
        {line('One-time spending', -oneTimeSpending)}
        {investing !== 0 && line('Investing', -investing)}
      </View>
      <View style={styles.added}>
        <Text type="bodyStrong">{added < 0 ? 'Taken from free money' : 'Added to free money'}</Text>
        <Amount type="amount" money={{ minor: added, currency: CURRENCY }} color={added < 0 ? 'loss' : 'profit'} />
        {added < 0 && (
          <Text type="small" color="inkSoft">
            More goes out than comes in.
          </Text>
        )}
      </View>
      <Once {...page} name={period.period} />
    </Card>
  );
}

function Arrow({ to, name, year, onPick }: { to: string | undefined; name: 'back' | 'forward'; year: number; onPick(period: string): void }) {
  const styles = useStyles();
  return (
    <Pressable
      role="button"
      aria-label={to === undefined ? (name === 'back' ? 'Nothing before' : 'Nothing after') : periodName(to, year)}
      disabled={to === undefined}
      onPress={() => to !== undefined && onPick(to)}
      style={[styles.arrow, to === undefined && styles.off]}
    >
      <Icon name={name} />
    </Pressable>
  );
}

function Once({ name, once, start, now, year, editing, saved, onEdit, saveOnce, removeOnce, close }: OverviewState & { name: string }) {
  const styles = useStyles();
  const form = editing?.what === 'once' ? editing : undefined;
  const item = form?.id === undefined ? undefined : once.find(({ id }) => id === form.id);
  // Removed on another device: the form closes by itself.
  const open = form && (form.id === undefined || item);
  const isYear = name.length === 4;
  return (
    <View style={styles.once}>
      <Text type="bodyStrong" role="heading" aria-level={3}>
        One-time spending
      </Text>
      {open ? (
        <SpendingForm
          key={form.id ?? 'new'}
          onlyOnce
          item={item && withoutMonth(item)}
          month={firstMonthOf(name, start.month)}
          year={isYear ? Number(name) : Math.max(year, Number(name.slice(0, 4)))}
          now={now}
          title={item ? `Editing ${item.name}` : 'New one-time spending'}
          onSave={(fields) => saveOnce(form.id, fields)}
          onRemove={item && (() => removeOnce(item))}
          onClose={close}
        />
      ) : (
        <View>
          {once.map(({ id, name, amount, month }) => (
            <ListRow key={id} name={name} detail={isYear ? nameOf(month) : undefined} saved={saved === id} onPress={() => onEdit({ what: 'once', id })}>
              <Amount money={{ minor: amount.minor, currency: CURRENCY }} />
            </ListRow>
          ))}
          <Button label="Add one-time spending" look="text" onPress={() => onEdit({ what: 'once' })} />
        </View>
      )}
    </View>
  );
}

const withoutMonth = <T extends { month: string }>({ month: _, ...item }: T) => item;

const useStyles = makeStyles(({ colors, wide }) => ({
  line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space[16], paddingVertical: space[12], borderBottomWidth: 1, borderBottomColor: colors.line },
  added: wide ? {} : { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space[16] },
  once: { gap: space[8], marginTop: wide ? 0 : space[8], ...(wide && { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space[20] }) },
  move: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: size.touch, height: size.touch, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.field },
  off: { opacity: 0.4 },
}));
