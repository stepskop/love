import { amountIn, type SpendingItem } from '@love/core';
import { View } from 'react-native';

import { Amount, Button, Card, FoldingList, ListRow, makeStyles, space, Text, useTheme } from '../../ui';
import { FormRow } from '../items/FormRow';
import { CURRENCY, whole } from '../items/items';
import { describeRegular, type Group } from './spending';
import type { SpendingPageState } from './useSpendingPage';

/** The regular expenses as they are planned in the picked month, and what is left of the income. */
export function PlanPart(page: SpendingPageState) {
  const styles = useStyles();
  const { groups, planned, unreadable } = page;
  return (
    <>
      <View style={styles.top}>
        <View>
          <Text type="heading" aria-level={2}>
            Plan
          </Text>
          <Text type="small" color="inkMuted">
            Regular expenses
          </Text>
        </View>
        <View style={styles.sum}>
          <Amount type="heading" money={whole(planned.perMonth)} />
          <Text type="small" color="inkMuted">
            A month on average
          </Text>
        </View>
      </View>
      <View style={styles.groups}>
        {groups.map((group) => (
          <View key={group.name} style={styles.group}>
            <GroupCard group={group} {...page} />
          </View>
        ))}
      </View>
      {unreadable.length > 0 && (
        <Card>
          <View>
            {unreadable.map(({ id, name }) => (
              <ListRow key={id} name={name || 'An item'} detail="From a newer version of Love. Update the app to see it. It isn’t counted here." />
            ))}
          </View>
        </Card>
      )}
      <Free {...page} />
    </>
  );
}

function GroupCard({ group: { name, items, perMonth }, picked, saved, onOpen }: { group: Group } & Pick<SpendingPageState, 'picked' | 'saved' | 'onOpen'>) {
  const styles = useStyles();
  // One that starts later shows what it will cost.
  const price = ({ amount, schedule }: SpendingItem) => amountIn(amount, schedule.kind !== 'once' && schedule.from > picked ? schedule.from : picked);
  return (
    <Card>
      <View>
        <View style={styles.title}>
          <Text type="heading" aria-level={3}>
            {name}
          </Text>
          <Amount money={whole(perMonth)} />
        </View>
        {items.length === 0 && (
          <View style={styles.nothing}>
            <Text color="inkMuted">Nothing here yet</Text>
          </View>
        )}
        <FoldingList>
          {items.map((item) => (
            <FormRow key={item.id} name={item.name} detail={describeRegular(item, picked)} saved={saved === item.id} onPress={() => onOpen({ what: 'item', id: item.id })}>
              <Amount money={{ minor: price(item), currency: CURRENCY }} />
            </FormRow>
          ))}
        </FoldingList>
        <Button label={`Add to ${name}`} look="text" onPress={() => onOpen({ what: 'new', group: name })} />
      </View>
    </Card>
  );
}

/** What is left in the planned year. It doesn't change with the picked month. */
function Free({ average: { free, problem }, hasIncome, taxed }: Pick<SpendingPageState, 'average' | 'hasIncome' | 'taxed'>) {
  const styles = useStyles();
  const { wide } = useTheme();
  if (problem !== undefined) {
    return (
      <Card>
        <Text role="alert" color="loss">
          {problem} Change it on the Taxes screen to see what is free to invest or save.
        </Text>
      </Card>
    );
  }
  if (!hasIncome) {
    return (
      <Card>
        <Text color="inkSoft">Add your income to see what is free to invest or save.</Text>
      </Card>
    );
  }
  return (
    <Card>
      <View style={styles.free}>
        <View style={styles.words}>
          <Text type="bodyStrong">Free to invest or save</Text>
          <Text type="small" color="inkMuted">
            A month on average, after regular and one-time expenses{taxed ? '' : '. No taxes are taken off. You can set them up on the Taxes screen.'}
          </Text>
        </View>
        <Amount type={wide ? 'amount' : 'heading'} money={whole(free)} color={free < 0 ? 'loss' : 'profit'} />
      </View>
    </Card>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[16], paddingTop: space[12], paddingHorizontal: wide ? 0 : space[16] },
  sum: { alignItems: 'flex-end' },
  groups: wide ? { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: space[20] } : { gap: space[16] },
  // Three beside each other. One more, from a newer version of the app, goes under them.
  group: wide ? { flexGrow: 1, flexBasis: '30%', minWidth: 0 } : {},
  title: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[12], paddingBottom: space[12], borderBottomWidth: 1, borderBottomColor: colors.line },
  nothing: { paddingVertical: space[14] },
  free: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[16] },
  words: { flex: 1 },
}));
