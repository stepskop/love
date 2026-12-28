import { formatMoney } from '@love/core';
import { View } from 'react-native';

import { Amount, Button, Card, IncomeMark, ListRow, makeStyles, PickRow, space, Text, useTheme } from '../../ui';
import { CURRENCY, describeItem, eachTime, yearTotals, type Stream } from './income';
import type { Open } from './open';

/** A stream with its items. */
export function StreamCard({ stream, year, open, onOpen }: { stream: Stream; year: number; open?: Open; onOpen(open: Open): void }) {
  const styles = useStyles();
  const { wide } = useTheme();
  const total = yearTotals([stream], year);
  return (
    <Card>
      <View style={styles.top}>
        <Text type="heading" style={styles.name}>
          {stream.name}
        </Text>
        <Text color="inkSoft">{total.value ? `${formatMoney({ minor: total.value.invoiced, currency: CURRENCY })} a year` : 'Check the formulas'}</Text>
      </View>

      {stream.items.length + stream.unreadable.length > 0 && (
        <View style={wide && styles.picks}>
          {stream.items.map((item) => {
            const amount = eachTime(stream, item, year);
            const row = {
              name: item.name,
              detail: describeItem(item, year),
              mark: <IncomeMark reachesBank={item.reachesBank} />,
              onPress: () => onOpen({ what: 'item', id: item.id }),
              children:
                amount.value === undefined ? (
                  <Text type="bodyStrong" color="loss">
                    Check the formula
                  </Text>
                ) : (
                  <Amount money={{ minor: amount.value, currency: CURRENCY }} />
                ),
            };
            return wide ? <PickRow key={item.id} {...row} picked={open?.what === 'item' && open.id === item.id} /> : <ListRow key={item.id} {...row} />;
          })}
          {stream.unreadable.map(({ id, name }) => (
            <ListRow key={id} name={name || 'An item'} detail="From a newer version of Love. Update the app to see it. It isn’t counted here." />
          ))}
        </View>
      )}

      <View style={styles.buttons}>
        <Button label="Add income or deduction" look="text" onPress={() => onOpen({ what: 'new-item', streamId: stream.id })} />
        <Button label="Edit stream" look="text" onPress={() => onOpen({ what: 'stream', id: stream.id })} />
      </View>
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: space[12] },
  name: { flexShrink: 1 },
  // The rows have their own space on the sides, for the color of the picked one.
  picks: { marginHorizontal: -space[12] },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[20] },
}));
