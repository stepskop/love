import { View } from 'react-native';

import { Amount, Button, Card, FoldingList, IncomeMark, ListRow, makeStyles, Saved, space, Text } from '../../ui';
import { FormRow } from '../items/FormRow';
import { CURRENCY, whole } from '../items/items';
import { amountFor, delayName, describeIncome } from './income';
import type { IncomePageState } from './useIncomePage';

type Props = { card: IncomePageState['cards'][number] } & Pick<IncomePageState, 'picked' | 'saved' | 'onOpen'>;

/** An income with its regular pay. What comes once is in its month, over the plan. */
export function StreamCard({ card: { stream, items, perMonth }, picked, saved, onOpen }: Props) {
  const styles = useStyles();
  return (
    <Card>
      <View>
        <View style={styles.head}>
          <View style={styles.top}>
            <View style={styles.name}>
              <Text type="heading" aria-level={3} style={styles.shrink}>
                {stream.name}
              </Text>
              <Button label="Edit" fullLabel={`Edit ${stream.name}`} look="text" onPress={() => onOpen({ what: 'stream', id: stream.id })} />
              {saved === stream.id && <Saved />}
            </View>
            <Amount money={whole(perMonth)} />
          </View>
          {stream.paidAfter > 0 && (
            <Text type="small" color="inkSoft">
              Money arrives {delayName(stream.paidAfter).toLowerCase()}
            </Text>
          )}
        </View>
        {items.length + stream.unreadable.length === 0 && (
          <View style={styles.nothing}>
            <Text color="inkMuted">No regular pay</Text>
          </View>
        )}
        <FoldingList>
          {items.map((item) => (
            <FormRow
              key={item.id}
              name={item.name}
              detail={describeIncome(item, stream, picked)}
              mark={<IncomeMark reachesBank={item.reachesBank} />}
              saved={saved === item.id}
              onPress={() => onOpen({ what: 'item', id: item.id })}
            >
              <Amount money={{ minor: amountFor(item, stream, picked), currency: CURRENCY }} />
            </FormRow>
          ))}
          {stream.unreadable.map(({ id, name }) => (
            <ListRow key={id} name={name || 'An item'} detail="From a newer version of Love. Update the app to see it. It isn’t counted here." />
          ))}
        </FoldingList>
        <Button label="Add pay or deduction" look="text" onPress={() => onOpen({ what: 'new-item', streamId: stream.id })} />
      </View>
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  head: { gap: space[4], paddingBottom: space[8], borderBottomWidth: 1, borderBottomColor: colors.line },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[12] },
  name: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[16] },
  shrink: { flexShrink: 1 },
  nothing: { paddingVertical: space[14] },
}));
