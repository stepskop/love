import { View } from 'react-native';

import { Card, makeStyles, Progress, space, Text } from '../../ui';
import type { SpendingPageState } from './useSpendingPage';

/** Of the whole year, so it stays the same when another month is picked. */
export function SharesCard({ shares, picked }: Pick<SpendingPageState, 'shares' | 'picked'>) {
  const styles = useStyles();
  return (
    <Card title={`Share of ${picked.slice(0, 4)}`}>
      {shares.map(({ name, share }) => (
        <View key={name} style={styles.share}>
          <View style={styles.name}>
            <Text>{name}</Text>
            <Text type="bodyStrong">{Math.round(share * 100)}%</Text>
          </View>
          <Progress label={`${name}, share of the year`} value={share} />
        </View>
      ))}
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  share: { gap: space[8] },
  name: { flexDirection: 'row', justifyContent: 'space-between', gap: space[12] },
}));
