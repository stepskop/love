import { formatMoney, type SpendingItem } from '@love/core';
import { useState } from 'react';
import { View } from 'react-native';

import { Amount, Button, ListRow, makeStyles, PickRow, Progress, radius, space, Text } from '../../ui';
import { CURRENCY, firstAmount, whole } from '../items/items';
import { describeSpending, percent, type Section } from './spending';
import type { SpendingPageState } from './useSpendingPage';

type Props = { section: Section } & Pick<SpendingPageState, 'year' | 'wide' | 'open' | 'saved' | 'onOpen' | 'form'>;

/** A group, or one-time spending, with its items. */
export function SectionList({ section, year, wide, open, saved, onOpen, form }: Props) {
  const styles = useStyles();
  const [unfolded, setUnfolded] = useState(false);
  const { group, items, ended, total, perMonth, share } = section;
  const isOpen = ({ id }: SpendingItem) => open?.what === 'item' && open.id === id;
  const showEnded = unfolded || ended.some(isOpen);
  const adding = wide && open?.what === 'new' && open.group === group;

  const row = (item: SpendingItem) => {
    const parts = {
      name: item.name,
      detail: describeSpending(item, year),
      saved: saved === item.id,
      onPress: () => onOpen({ what: 'item', id: item.id }),
      children: <Amount money={{ minor: firstAmount(item, year), currency: CURRENCY }} />,
    };
    if (!wide) return <ListRow key={item.id} {...parts} />;
    // The form takes the place of the row.
    if (isOpen(item)) return <View key={item.id} style={styles.form}>{form?.content}</View>;
    return (
      <View key={item.id} style={styles.line}>
        <View style={styles.pick}>
          <PickRow {...parts} />
        </View>
      </View>
    );
  };

  return (
    <View>
      <View style={[styles.top, wide && styles.line]}>
        <Text type="heading">{group ?? 'One-time'}</Text>
        <Text type="bodyStrong">{group === undefined ? `${formatMoney({ minor: total, currency: CURRENCY })} in ${year}` : `${formatMoney(whole(perMonth))} a month`}</Text>
      </View>
      {!wide && (
        <View style={styles.share}>
          <View style={styles.bar}>
            <Progress label={`${group ?? 'One-time'}, share of spending`} value={share} />
          </View>
          <Text type="small" color="inkMuted">
            {percent(share)} of spending
          </Text>
        </View>
      )}
      {showEnded && ended.map(row)}
      {items.map(row)}
      {adding && <View style={styles.form}>{form?.content}</View>}
      <View style={styles.buttons}>
        {!adding && <Button label={group === undefined ? 'Add one-time spending' : `Add to ${group}`} look="text" onPress={() => onOpen({ what: 'new', group })} />}
        {ended.length > 0 && !showEnded && <Button label={`Show ended before ${year} (${ended.length})`} look="text" onPress={() => setUnfolded(true)} />}
      </View>
    </View>
  );
}

export function Unreadable({ unreadable }: Pick<SpendingPageState, 'unreadable'>) {
  return unreadable.map(({ id, name }) => (
    <ListRow key={id} name={name || 'An item'} detail="From a newer version of Love. Update the app to see it. It isn’t counted here." />
  ));
}

const useStyles = makeStyles(({ colors, wide }) => ({
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: space[12], paddingBottom: wide ? space[12] : space[8] },
  line: { borderBottomWidth: 1, borderBottomColor: colors.line },
  // The rows have their own space on the sides, for the color of the picked one.
  pick: { marginHorizontal: -space[12] },
  form: { marginVertical: space[8], padding: space[20], borderWidth: 2, borderColor: colors.accent, borderRadius: radius.row },
  share: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  bar: { flex: 1 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[20] },
}));
