import { useState } from 'react';
import { View } from 'react-native';

import { describeStatus } from '../../data/describe';
import { messageOf, useAccount, useStatus, useStore } from '../../data/StoreProvider';
import { Button, Card, makeStyles, space, Text, useTheme } from '../../ui';
import { useFormsContext } from '../items/FormsProvider';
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
  const { email, signOut } = useAccount();
  const { leave } = useFormsContext();
  const styles = useStyles();
  const online = !status || status.kind === 'online' || status.kind === 'offline';
  const [error, setError] = useState<string>();
  return (
    <Card title="Data">
      <Text testID="status" role="status">
        {status && describeStatus(status)}
      </Text>
      {email !== undefined && (
        <View style={styles.line}>
          <Text>Signed in as</Text>
          <Text type="bodyStrong" style={styles.value}>
            {email}
          </Text>
        </View>
      )}
      <View style={styles.buttons}>
        {/* A browser has nothing of its own that could be sent. */}
        {!online && <Button label="Sync now" onPress={() => void store.sync()} />}
        {email !== undefined && (
          <Button
            label="Sign out"
            onPress={() => {
              setError(undefined);
              leave(() => void signOut().catch((reason) => setError(`You are still signed in. ${messageOf(reason)}`)));
            }}
          />
        )}
      </View>
      {error !== undefined && (
        <Text role="alert" color="loss">
          {error}
        </Text>
      )}
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space[20] },
  column: { flex: 1 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: space[16], paddingVertical: space[12], borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  value: { flexShrink: 1, textAlign: 'right' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space[12] },
}));
