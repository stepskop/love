import type { ServiceId } from '@love/connections';
import { SETTINGS_ID } from '@love/core';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { connectedTo, useApps } from '../../data/AppsProvider';
import { useStore } from '../../data/StoreProvider';
import { Button, Card, ListRow, Text } from '../../ui';
import { ConnectFakturoid } from '../apps/ConnectFakturoid';
import { ConnectTrading212 } from '../apps/ConnectTrading212';
import { useInvoiceData } from '../invoices/useInvoiceData';
import { useFormsContext } from '../items/FormsProvider';
import { formatCount } from '../items/items';
import { Problem, Question, useAction } from './parts';
import { RequestsForm } from './RequestsForm';

/** What each one is called, and what is lost without it. */
const APPS: Record<ServiceId, { name: string; forgets: string }> = {
  trading212: { name: 'Trading 212', forgets: 'Love forgets the key and your portfolio. Nothing changes in Trading 212. To connect again, you need the key and its secret.' },
  fakturoid: { name: 'Fakturoid', forgets: 'Love forgets the key and your invoices. Nothing changes in Fakturoid. To connect again, you need the Client ID and its secret.' },
};
const FORMS: Record<ServiceId, typeof ConnectFakturoid> = { trading212: ConnectTrading212, fakturoid: ConnectFakturoid };
/** What is in the Fakturoid account's row about its requests, to say that it was saved. */
const REQUESTS = 'fakturoidRequests';

/** The outside services that Love gets data from. */
export function ConnectedAppsCard() {
  const store = useStore();
  const { now, error: unknown, keptOn, disconnect } = useApps();
  const { data } = useInvoiceData();
  const { saved, showSaved } = useFormsContext();
  const [open, setOpen] = useState<{ what: 'connect' | 'disconnect'; service: ServiceId } | { what: 'requests' }>();
  const { error, busy, run } = useAction();
  const trading212 = connectedTo('trading212', now);
  const fakturoid = connectedTo('fakturoid', now);
  const about: Record<ServiceId, string | undefined> = { trading212: trading212 && `${trading212.data.currency} account`, fakturoid: fakturoid?.data.account };
  const close = () => setOpen(undefined);
  const Form = open?.what === 'connect' ? FORMS[open.service] : undefined;
  // Stays while the question fades out.
  const asked = useRef<ServiceId>('trading212');
  if (open?.what === 'disconnect') asked.current = open.service;
  const leaving = asked.current;
  return (
    <Card title="Connected apps">
      {now ? (
        <View>
          {(['trading212', 'fakturoid'] as const).map((service) => {
            const { name } = APPS[service];
            return (
              <ListRow key={service} name={name} detail={about[service] ?? 'Not connected'}>
                {about[service] !== undefined ? (
                  <Button label="Disconnect" fullLabel={`Disconnect ${name}`} look="text" onPress={() => setOpen({ what: 'disconnect', service })} />
                ) : (
                  now.cannotConnect === undefined && <Button label="Connect" fullLabel={`Connect ${name}`} look="text" onPress={() => setOpen({ what: 'connect', service })} />
                )}
              </ListRow>
            );
          })}
          {fakturoid && data && (
            <ListRow name="Fakturoid requests a month" detail="How many your plan allows" saved={saved === REQUESTS} onPress={() => setOpen({ what: 'requests' })}>
              {formatCount(data.mostRequests)}
            </ListRow>
          )}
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
      {Form && <Form onClose={close} />}
      {open?.what === 'requests' && data && (
        <RequestsForm
          most={data.mostRequests}
          onSave={async (fakturoidRequests) => {
            await store.save([{ kind: 'settings', id: SETTINGS_ID, fields: { fakturoidRequests } }]);
            showSaved(REQUESTS);
          }}
          onClose={close}
        />
      )}
      <Question
        open={open?.what === 'disconnect'}
        title={`Disconnect ${APPS[leaving].name}?`}
        text={APPS[leaving].forgets}
        yes="Disconnect"
        busy={busy}
        onYes={() => void run(() => disconnect(leaving), 'It is still connected.').then(close)}
        onClose={close}
      />
    </Card>
  );
}
