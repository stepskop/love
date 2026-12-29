import { useState } from 'react';

import { useApps } from '../../data/AppsProvider';
import { Field, Text } from '../../ui';
import { FormWindow } from '../items/FormWindow';
import { useSaving } from '../items/useSaving';

/** Asks for the key. It is tried at once, and kept only if it works. */
export function ConnectTrading212({ onClose }: { onClose(): void }) {
  const { connect, keptOn } = useApps();
  const [key, setKey] = useState('');
  const [secret, setSecret] = useState('');
  const complete = key.trim() !== '' && secret.trim() !== '';
  const form = useSaving({
    unsaved: key !== '' || secret !== '',
    save: complete ? () => connect('trading212', { key, secret }) : undefined,
    onClose,
  });
  const missing = (value: string, name: string) => (form.tried && value.trim() === '' ? `Paste the ${name} from Trading 212.` : undefined);
  return (
    <FormWindow title="Trading 212" form={form} save={form.busy ? 'Connecting…' : 'Connect'}>
      <Text color="inkSoft">
        In the Trading 212 app, open Settings, then API, and create a key in your real account. Let it read your account data, history and portfolio, and nothing that places orders.
      </Text>
      <Field label="API key" kind="key" value={key} onChangeText={setKey} error={missing(key, 'key')} disabled={form.busy} autoComplete="off" autoFocus />
      <Field label="API secret" kind="password" value={secret} onChangeText={setSecret} error={missing(secret, 'secret')} disabled={form.busy} autoComplete="off" onSubmit={form.save} />
      <Text type="small" color="inkMuted">
        {keptOn === 'server' ? 'Your server keeps both encrypted, and never shows them again.' : 'Both stay on this device.'} The first time can take a minute, because Love reads your whole history of deposits.
      </Text>
    </FormWindow>
  );
}
