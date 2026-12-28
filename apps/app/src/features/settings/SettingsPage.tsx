import { View } from 'react-native';

import { describeStatus } from '../../data/describe';
import { useStatus, useStore } from '../../data/StoreProvider';
import { Button, Card, makeStyles, space, Text, useTheme } from '../../ui';
import { Page } from '../navigation/Page';
import { AppearanceCard } from './AppearanceCard';

/** The sync status and the look. The rest of Settings comes with accounts, invoices and investments. */
export function SettingsPage() {
  const styles = useStyles();
  const { wide } = useTheme();
  if (!wide) {
    return (
      <Page title="Settings">
        <DataCard />
        <AppearanceCard />
      </Page>
    );
  }
  return (
    <Page title="Settings">
      <View style={styles.columns}>
        <View style={styles.column}>
          <DataCard />
        </View>
        <View style={styles.column}>
          <AppearanceCard />
        </View>
      </View>
    </Page>
  );
}

function DataCard() {
  const store = useStore();
  const status = useStatus();
  return (
    <Card title="Data">
      <Text testID="status" role="status">
        {status && describeStatus(status)}
      </Text>
      <Button label="Sync now" onPress={() => void store.sync()} />
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space[20] },
  column: { flex: 1 },
}));
