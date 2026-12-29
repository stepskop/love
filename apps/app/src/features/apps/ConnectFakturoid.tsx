import { useState } from 'react';

import { useApps } from '../../data/AppsProvider';
import { Field, Text } from '../../ui';
import { FormWindow } from '../items/FormWindow';
import { useSaving } from '../items/useSaving';

const isEmail = (text: string) => /^[!-?A-~]+@[!-?A-~]+$/.test(text.trim());

/** Asks for the key. It is tried at once, and kept only if it works. */
export function ConnectFakturoid({ onClose }: { onClose(): void }) {
  const { connect, keptOn } = useApps();
  const [id, setId] = useState('');
  const [secret, setSecret] = useState('');
  const [email, setEmail] = useState('');
  const complete = id.trim() !== '' && secret.trim() !== '' && isEmail(email);
  const form = useSaving({
    unsaved: id !== '' || secret !== '' || email !== '',
    save: complete ? () => connect('fakturoid', { id, secret, email }) : undefined,
    failed: 'Fakturoid isn’t connected.',
    onClose,
  });
  const missing = (value: string, name: string) => (form.tried && value.trim() === '' ? `Paste the ${name} from Fakturoid.` : undefined);
  return (
    <FormWindow title="Fakturoid" form={form} save={form.busy ? 'Connecting…' : 'Connect'}>
      <Text color="inkSoft">In Fakturoid, open Settings, then your user account, and copy the Client ID and Client Secret for the API. They let Love read your clients and invoices, and issue an invoice when you confirm it.</Text>
      <Field label="Client ID" kind="key" value={id} onChangeText={setId} error={missing(id, 'Client ID')} disabled={form.busy} autoComplete="off" autoFocus />
      <Field label="Client Secret" kind="password" value={secret} onChangeText={setSecret} error={missing(secret, 'Client Secret')} disabled={form.busy} autoComplete="off" />
      <Field
        label="Contact email"
        kind="email"
        value={email}
        onChangeText={setEmail}
        hint="Fakturoid wants to know who to write to if something goes wrong. Love sends it only to Fakturoid."
        error={form.tried && !isEmail(email) ? 'Enter an email, such as me@example.com' : undefined}
        disabled={form.busy}
        autoComplete="email"
        onSubmit={form.save}
      />
      <Text type="small" color="inkMuted">
        {keptOn === 'server' ? 'Your server keeps them encrypted, and never shows them again.' : 'They stay on this device.'}
      </Text>
    </FormWindow>
  );
}
