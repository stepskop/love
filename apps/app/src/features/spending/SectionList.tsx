import { formatMoney, type SpendingItem } from '@love/core';
import { useState } from 'react';
import { View } from 'react-native';

import { Amount, Button, FoldingList, ListRow, makeStyles, Progress, space, Text } from '../../ui';
import { CURRENCY, firstAmount, whole } from '../items/items';
import { FormRow } from '../items/FormRow';
import { describeSpending, percent, type Section } from './spending';
import type { SpendingPageState } from './useSpendingPage';

type Props = { section: Section } & Pick<SpendingPageState, 'year' | 'wide' | 'saved' | 'onOpen'>;

/** A group, or one-time spending, with its items. */
export function SectionList({ section, year, wide, saved, onOpen }: Props) {
  const styles = useStyles();
  const [unfolded, setUnfolded] = useState(false);
  const { group, items, ended, total, perMonth, share } = section;

  const row = (item: SpendingItem) => (
    <FormRow key={item.id} name={item.name} detail={describeSpending(item, year)} saved={saved === item.id} onPress={() => onOpen({ what: 'item', id: item.id })}>
      <Amount money={{ minor: firstAmount(item, year), currency: CURRENCY }} />
    </FormRow>
  );

  return (
    <View>
      <View style={[styles.top, wide && styles.line]}>
        <Text type="heading">{group ?? 'One-time'}</Text>
        <Text type="bodyStrong">{group === undefined ? `${formatMoney({ minor: total, currency: CURRENCY })} in ${year}` : `${formatMoney(whole(perMonth))} a month`}</Text>
      </View>
      {!wide && (
        <View style={styles.share}>
          <View style={styles.bar}>
            <Progress label={`${group ?? 'One-time'}, share of expenses`} value={share} />
          </View>
          <Text type="small" color="inkMuted">
            {percent(share)} of expenses
          </Text>
        </View>
      )}
      <FoldingList>
        {unfolded && ended.map(row)}
        {items.map(row)}
      </FoldingList>
      <View style={styles.buttons}>
        <Button label={group === undefined ? 'Add one-time expense' : `Add to ${group}`} look="text" onPress={() => onOpen({ what: 'new', group })} />
        {ended.length > 0 && !unfolded && <Button label={`Show ended before ${year} (${ended.length})`} look="text" onPress={() => setUnfolded(true)} />}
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
  share: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  bar: { flex: 1 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[20] },
}));
