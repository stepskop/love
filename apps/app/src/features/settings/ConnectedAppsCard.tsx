import { useState } from 'react';
import { View } from 'react-native';

import { connectedTo, useApps } from '../../data/AppsProvider';
import { Button, Card, ListRow, Text } from '../../ui';
import { ConnectTrading212 } from '../apps/ConnectTrading212';
import { Problem, Question, useAction } from './parts';

/** The outside services that Love gets data from. Fakturoid comes with Invoices. */
export function ConnectedAppsCard() {
  const { now, error: unknown, keptOn, disconnect } = useApps();
  const [open, setOpen] = useState<'connect' | 'disconnect'>();
  const { error, busy, run } = useAction();
  const trading212 = connectedTo('trading212', now);
  const close = () => setOpen(undefined);
  return (
    <Card title="Connected apps">
      {now ? (
        <View>
          <ListRow name="Trading 212" detail={trading212 ? `${trading212.data.currency} account` : 'Not connected'}>
            {trading212 ? (
              <Button label="Disconnect" fullLabel="Disconnect Trading 212" look="text" onPress={() => setOpen('disconnect')} />
            ) : (
              now.cannotConnect === undefined && <Button label="Connect" fullLabel="Connect Trading 212" look="text" onPress={() => setOpen('connect')} />
            )}
          </ListRow>
        </View>
      ) : (
        <Text role="status" color="inkMuted">
          {unknown ?? 'Looking for connected apps…'}
        </Text>
      )}
      <Problem text={error} />
      <Text type="small" color="inkMuted">
        {now?.cannotConnect ?? (keptOn === 'server' ? 'Your server keeps the access keys and does the refreshing.' : 'The access keys stay on this device.')}
      </Text>
      {open === 'connect' && <ConnectTrading212 onClose={close} />}
      <Question
        open={open === 'disconnect'}
        title="Disconnect Trading 212?"
        text="Love forgets the key and your portfolio. Nothing changes in Trading 212. To connect again, you need the key and its secret."
        yes="Disconnect"
        busy={busy}
        onYes={() => run(() => disconnect('trading212'), 'It is still connected.').then(close)}
        onClose={close}
      />
    </Card>
  );
}
