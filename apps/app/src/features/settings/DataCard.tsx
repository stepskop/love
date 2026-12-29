import { useState } from 'react';
import { View } from 'react-native';

import type { Backup, Connection } from '../../data/connection';
import { describeStatus } from '../../data/describe';
import { messageOf, useAccount, useStatus } from '../../data/StoreProvider';
import { Button, Card, Dialog, makeStyles, space, Text, useTheme } from '../../ui';
import { dayOf } from '../account/days';
import { useFormsContext } from '../items/FormsProvider';

/** Where the data is, and what can be done with all of it. */
export function DataCard() {
  const { connection, email } = useAccount();
  const { leave } = useFormsContext();
  const { error, run } = useAction();
  const status = useStatus();
  return (
    <Card title="Data">
      <Text testID="status" role="status">
        {status && describeStatus(status)}
      </Text>
      {/* The phone has no account and no backups yet. */}
      {email !== undefined && (
        <>
          <Lines lines={[['Signed in as', email]]} />
          <Button label="Sign out" onPress={() => leave(() => void run(connection.signOut, 'You are still signed in.'))} />
          <Problem text={error} />
          <Backups connection={connection} />
        </>
      )}
    </Card>
  );
}

function Backups({ connection }: { connection: Connection }) {
  const styles = useStyles();
  const { leave } = useFormsContext();
  const { error, busy, run } = useAction();
  const [picked, setPicked] = useState<Backup>();
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState(false);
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
      {done && <Text role="status">The backup is restored.</Text>}
      <Problem text={error} />
      <Question
        open={asking}
        title="Replace everything with this backup?"
        text={`It was saved ${picked ? dayOf(picked.savedAt, Date.now()) : ''}. What you added or changed after that is gone.`}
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
}));
