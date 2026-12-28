import { describeStatus } from '../data/describe';
import { useStatus, useStore } from '../data/StoreProvider';
import { Page } from '../features/navigation/Page';
import { Button, Card, Text } from '../ui';

/** Only the sync status. The rest of Settings comes with accounts. */
export default function Settings() {
  const store = useStore();
  const status = useStatus();
  return (
    <Page title="Settings">
      <Card title="Data">
        <Text testID="status" role="status">
          {status && describeStatus(status)}
        </Text>
        <Button label="Sync now" onPress={() => void store.sync()} />
      </Card>
    </Page>
  );
}
