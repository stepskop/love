import { View } from 'react-native';

import { Card, makeStyles, Progress, space, Text, useTheme } from '../../ui';
import { formatCount } from '../items/items';
import type { Total } from './invoices';

interface SumProps {
  name: string;
  total: Total;
  late?: boolean;
}

/** One of the cards over the list, on a wide screen. */
export function SumCard({ name, total: { sum, detail }, late = false }: SumProps) {
  return (
    <Card tall>
      <View>
        <Text color="inkMuted" role="heading" aria-level={2}>
          {name}
        </Text>
        <Text type="amount" role="none" color={late ? 'loss' : 'ink'} numberOfLines={1} adjustsFontSizeToFit>
          {sum}
        </Text>
        <Text color="inkMuted">{detail}</Text>
      </View>
    </Card>
  );
}

/** The same as half of a card, on the phone. */
export function SumPart({ name, total: { sum, detail }, late = false }: SumProps) {
  const styles = useStyles();
  return (
    <View style={styles.part}>
      <Text color="inkMuted" role="heading" aria-level={2}>
        {name}
      </Text>
      <Text type="heading" role="none" color={late ? 'loss' : 'ink'} numberOfLines={1} adjustsFontSizeToFit>
        {sum}
      </Text>
      <Text type="small" color="inkMuted">
        {detail}
      </Text>
    </View>
  );
}

export function RequestsBar({ used, most, month }: { used: number; most: number; month: string }) {
  const styles = useStyles();
  const { wide } = useTheme();
  const name = `Fakturoid requests in ${month}`;
  return (
    <View style={wide ? styles.wide : styles.narrow}>
      <View style={wide ? undefined : styles.line}>
        <Text color="inkMuted" role="heading" aria-level={2}>
          {name}
        </Text>
        {wide ? (
          <Text type="amount" role="none">
            {formatCount(used)}{' '}
            <Text type="subheading" role="none" color="inkMuted">
              of {formatCount(most)}
            </Text>
          </Text>
        ) : (
          <Text type="bodyStrong">
            {formatCount(used)} of {formatCount(most)}
          </Text>
        )}
      </View>
      <Progress label={name} value={used / most} />
    </View>
  );
}

const useStyles = makeStyles(() => ({
  part: { flex: 1, minWidth: 0 },
  wide: { gap: space[8] },
  narrow: { gap: space[8] },
  line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space[12] },
}));
