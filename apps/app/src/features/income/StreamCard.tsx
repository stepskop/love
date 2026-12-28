import { formatMoney } from '@love/core';
import { View } from 'react-native';

import { Amount, Button, Card, FoldingList, IncomeMark, LineOrForm, ListRow, makeStyles, Saved, space, Text, useTheme } from '../../ui';
import { CURRENCY, firstAmount } from '../items/items';
import { FormRow } from '../items/FormRow';
import { delayName, describeIncome } from './income';
import type { IncomePageState } from './useIncomePage';

type Props = { stream: IncomePageState['streams'][number] } & Pick<IncomePageState, 'year' | 'open' | 'saved' | 'onOpen' | 'form'>;

/** A stream with its items. On a wide screen, a form opens in the place of what it changes. */
export function StreamCard({ stream, year, open, saved, onOpen, form }: Props) {
  const styles = useStyles();
  const { wide } = useTheme();
  const editing = wide && open?.what === 'stream' && open.id === stream.id;
  const adding = wide && open?.what === 'new-item' && open.streamId === stream.id;
  const top = (
    <View style={styles.head}>
      <View style={styles.top}>
        <View style={styles.name}>
          <Text type="heading" style={styles.shrink}>
            {stream.name}
          </Text>
          <Button label="Edit" fullLabel={`Edit ${stream.name}`} look="text" onPress={() => onOpen({ what: 'stream', id: stream.id })} />
          {saved === stream.id && <Saved />}
        </View>
        <Text color="inkMuted">{formatMoney({ minor: stream.invoiced, currency: CURRENCY })} a year</Text>
      </View>
      {stream.paidAfter > 0 && (
        <Text type="small" color="inkSoft">
          Money arrives {delayName(stream.paidAfter).toLowerCase()}
        </Text>
      )}
    </View>
  );
  return (
    <Card>
      <LineOrForm form={editing && form?.content}>{top}</LineOrForm>

      {(stream.items.length + stream.unreadable.length > 0 || adding) && (
        <View>
          <FoldingList>
            {stream.items.map((item) => (
              <FormRow
                key={item.id}
                name={item.name}
                detail={describeIncome(item, year)}
                mark={<IncomeMark reachesBank={item.reachesBank} />}
                saved={saved === item.id}
                onPress={() => onOpen({ what: 'item', id: item.id })}
                form={open?.what === 'item' && open.id === item.id && form?.content}
              >
                <Amount money={{ minor: firstAmount(item, year), currency: CURRENCY }} />
              </FormRow>
            ))}
            {stream.unreadable.map(({ id, name }) => (
              <ListRow key={id} name={name || 'An item'} detail="From a newer version of Love. Update the app to see it. It isn’t counted here." />
            ))}
            {adding && form?.content}
          </FoldingList>
        </View>
      )}

      {!adding && <Button label="Add income or deduction" look="text" onPress={() => onOpen({ what: 'new-item', streamId: stream.id })} />}
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space[12] },
  name: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', columnGap: space[16] },
  shrink: { flexShrink: 1 },
  head: { gap: space[12] },
}));
