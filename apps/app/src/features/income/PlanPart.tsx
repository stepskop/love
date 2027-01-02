import { View } from 'react-native';

import { Amount, makeStyles, space, Text } from '../../ui';
import { whole } from '../items/items';
import { StreamCard } from './StreamCard';
import type { IncomePageState } from './useIncomePage';

/** The regular income as it is planned in the picked month. */
export function PlanPart(page: IncomePageState) {
  const styles = useStyles();
  return (
    <>
      <View style={styles.top}>
        <View>
          <Text type="heading" aria-level={2}>
            Plan
          </Text>
          <Text type="small" color="inkMuted">
            Regular incomes
          </Text>
        </View>
        <View style={styles.sum}>
          <Amount type="heading" money={whole(page.perMonth)} />
          <Text type="small" color="inkMuted">
            A month on average
          </Text>
        </View>
      </View>
      <View style={styles.cards}>
        {page.cards.map((card) => (
          <View key={card.stream.id} style={styles.card}>
            <StreamCard card={card} {...page} />
          </View>
        ))}
      </View>
    </>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[16], paddingTop: space[12], paddingHorizontal: wide ? 0 : space[16] },
  sum: { alignItems: 'flex-end' },
  // Two beside each other, and each as wide as the others, also the last one alone.
  cards: wide ? { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', margin: -space[20] / 2 } : { gap: space[16] },
  card: wide ? { width: '50%', padding: space[20] / 2 } : {},
}));
