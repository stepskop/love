import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Page } from '../features/navigation/Page';
import { Card, Icon, makeStyles, size, space, Text } from '../ui';

const PLACES = [
  { name: 'Invoices', href: '/invoices', detail: 'What is waiting and what is late' },
  { name: 'Taxes', href: '/taxes', detail: 'Your yearly limit and next payments' },
  { name: 'Settings', href: '/settings', detail: 'Sync' },
] as const;

/** Phones only: what doesn't fit in the bottom bar. */
export default function More() {
  const styles = useStyles();
  return (
    <Page title="More">
      <Card>
        <View>
          {PLACES.map(({ name, href, detail }, i) => (
            <Pressable key={href} role="link" onPress={() => router.navigate(href)} style={[styles.row, i > 0 && styles.line]}>
              <View style={styles.words}>
                <Text type="bodyStrong">{name}</Text>
                <Text type="small" color="inkSoft">
                  {detail}
                </Text>
              </View>
              <Icon name="forward" />
            </Pressable>
          ))}
        </View>
      </Card>
    </Page>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[16], minHeight: size.touch, paddingVertical: space[12] },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  words: { flex: 1 },
}));
