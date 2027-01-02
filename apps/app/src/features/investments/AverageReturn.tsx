import { View } from 'react-native';

import { makeStyles, radius, space, Text } from '../../ui';
import { rateText } from './investments';

/** Under the split of the invest plan, and in its form, where it changes while typing. */
export function AverageReturn({ rate }: { rate: number | undefined }) {
  const styles = useStyles();
  return (
    <View style={styles.average}>
      <View style={styles.words}>
        <Text type="bodyStrong">Average yearly return</Text>
        <Text type="small" color="inkSoft">
          Last 5 years of this split. At most 20% is counted.
        </Text>
      </View>
      <Text type="amount" role="none">
        {rate === undefined ? '–' : rateText(rate)}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  average: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[16], padding: space[16], borderRadius: radius.field, backgroundColor: colors.page },
  words: { flexShrink: 1 },
}));
