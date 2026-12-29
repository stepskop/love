import { useEffect, useState } from 'react';
import { View } from 'react-native';

import type { Backup, BrowserConnection, Connection, DeviceConnection } from '../../data/connection';
import { describeStatus } from '../../data/describe';
import { messageOf, useAccount, useStatus, useStore } from '../../data/StoreProvider';
import { Button, Card, Dialog, makeStyles, space, Text, useTheme } from '../../ui';
import { ConnectWindow } from '../account/ConnectFlow';
import { dayOf } from '../account/days';
import { useFormsContext } from '../items/FormsProvider';

/** Where the data is, and what can be done with all of it. */
export function DataCard() {
  const { connection } = useAccount();
  return <Card title="Data">{connection.on === 'browser' ? <InBrowser connection={connection} /> : <OnDevice connection={connection} />}</Card>;
}

function InBrowser({ connection }: { connection: BrowserConnection }) {
  const { email } = useAccount();
  const { leave } = useFormsContext();
  const { error, run } = useAction();
  const status = useStatus();
  return (
    <>
      <Text testID="status" role="status">
        {status && describeStatus(status)}
      </Text>
      <Lines lines={[['Signed in as', email!]]} />
      <Button label="Sign out" onPress={() => leave(() => void run(connection.signOut, 'You are still signed in.'))} />
      <Problem text={error} />
      <Backups connection={connection} synced={false} />
    </>
  );
}

function OnDevice({ connection }: { connection: DeviceConnection }) {
  const styles = useStyles();
  const { email, server } = useAccount();
  const { leave } = useFormsContext();
  const store = useStore();
  const status = useStatus();
  const [open, setOpen] = useState<'connect' | 'disconnect'>();
  const { error, busy, run } = useAction();
  const signedOut = status?.kind === 'signedOut';
  const unsent = status?.kind === 'waiting' ? ' What wasn’t sent yet stays only here.' : '';
  return (
    <>
      <View>
        <Text type="subheading" testID="status" role="status">
          {server ? status && describeStatus(status) : 'Only on this device'}
        </Text>
        <Text color="inkMuted">
          {server ? 'Works offline too. Changes are sent when you’re back online.' : 'Nothing is sent anywhere. If you lose the device, a backup is the only copy.'}
        </Text>
      </View>
      {server && <Lines lines={[['Server', server.replace(/^https?:\/\//, '')], ['Signed in as', email!]]} />}
      <View style={styles.buttons}>
        {/* The first sync can replace what a form is about. */}
        {(!server || signedOut) && <Button label={server ? 'Sign in again' : 'Connect to a server'} look="main" onPress={() => leave(() => setOpen('connect'))} />}
        {server && !signedOut && <Button label="Sync now" look="main" onPress={() => void store.sync()} />}
        {server && <Button label="Disconnect" onPress={() => setOpen('disconnect')} />}
      </View>
      <Problem text={error} />
      <Backups connection={connection} synced={server !== undefined} />
      {open === 'connect' && (
        <ConnectWindow connection={connection} known={server ? { server, email: email! } : undefined} onBack={() => setOpen(undefined)} onDone={() => setOpen(undefined)} />
      )}
      <Question
        open={open === 'disconnect'}
        title="Stop syncing on this device?"
        text={`Your data stays here and on the server.${unsent}`}
        yes="Stop syncing"
        busy={busy}
        onYes={() => run(() => connection.disconnect(), 'It is still connected.').then(() => setOpen(undefined))}
        onClose={() => setOpen(undefined)}
      />
    </>
  );
}

function Backups({ connection, synced }: { connection: Connection; synced: boolean }) {
  const styles = useStyles();
  const { leave } = useFormsContext();
  const { error, busy, run } = useAction();
  const [saved, setSaved] = useState<Backup>();
  const [picked, setPicked] = useState<Backup>();
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (connection.on === 'device') connection.savedBackup().then(setSaved, () => {});
  }, [connection, synced]);
  const now = Date.now();
  const ask = (backup: Backup | undefined) => {
    if (!backup) return;
    setDone(false);
    setPicked(backup);
    setAsking(true);
  };
  return (
    <View style={styles.backups}>
      <View>
        <Text type="bodyStrong">Backup</Text>
        <Text color="inkMuted">One file with everything. You choose where to keep it.</Text>
      </View>
      <View style={styles.buttons}>
        <Button label="Save a backup" disabled={busy} onPress={() => void run(() => connection.saveBackup(), 'The backup wasn’t saved.')} />
        <Button label="Restore" disabled={busy} onPress={() => leave(() => void run(async () => ask(await connection.pickBackup())))} />
      </View>
      {saved && (
        <View style={styles.saved}>
          <Text style={styles.words}>{`From before you connected ${dayOf(saved.savedAt, now)}`}</Text>
          <Button label="Restore" fullLabel="Restore the backup from before you connected" look="text" disabled={busy} onPress={() => leave(() => ask(saved))} />
        </View>
      )}
      {done && <Text role="status">The backup is restored.</Text>}
      <Problem text={error} />
      <Question
        open={asking}
        title="Replace everything with this backup?"
        text={`It was saved ${picked ? dayOf(picked.savedAt, now) : ''}. What you added or changed after that is gone${synced ? ', on the server and your other devices too' : ''}.`}
        yes="Restore"
        busy={busy}
        onYes={() =>
          run(async () => {
            await picked!.restore();
            setDone(true);
          }, 'Nothing was restored.').then(() => setAsking(false))
        }
        onClose={() => setAsking(false)}
      />
    </View>
  );
}

interface QuestionProps {
  open: boolean;
  title: string;
  text: string;
  yes: string;
  busy: boolean;
  onYes(): void;
  onClose(): void;
}

function Question({ open, title, text, yes, busy, onYes, onClose }: QuestionProps) {
  const { phone } = useTheme();
  return (
    <Dialog open={open} title={title} text={text} onClose={onClose}>
      <Button label={yes} look="main" wide={phone} disabled={busy} onPress={onYes} />
      <Button label="Cancel" wide={phone} disabled={busy} onPress={onClose} />
    </Dialog>
  );
}

function Lines({ lines }: { lines: [name: string, value: string][] }) {
  const styles = useStyles();
  return (
    <View style={styles.lines}>
      {lines.map(([name, value]) => (
        <View key={name} style={styles.line}>
          <Text>{name}</Text>
          <Text type="bodyStrong" style={styles.value}>
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Problem({ text }: { text: string | undefined }) {
  if (text === undefined) return null;
  return (
    <Text role="alert" color="loss">
      {text}
    </Text>
  );
}

/** Runs one thing at a time, and shows why it failed. `failed` says what that means. */
function useAction() {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>, failed?: string) => {
    setError(undefined);
    setBusy(true);
    try {
      await work();
    } catch (reason) {
      setError([failed, messageOf(reason)].filter(Boolean).join(' '));
    } finally {
      setBusy(false);
    }
  };
  return { error, busy, run };
}

const useStyles = makeStyles(({ colors }) => ({
  lines: { borderBottomWidth: 1, borderColor: colors.line },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: space[16], paddingVertical: space[12], borderTopWidth: 1, borderColor: colors.line },
  value: { flexShrink: 1, textAlign: 'right' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space[12] },
  backups: { gap: space[12], paddingTop: space[16], borderTopWidth: 1, borderColor: colors.line },
  saved: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[16] },
  words: { flexShrink: 1 },
}));
