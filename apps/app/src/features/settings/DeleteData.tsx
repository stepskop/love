import { useState } from 'react';
import { View } from 'react-native';

import type { DeviceConnection } from '../../data/connection';
import type { Status } from '../../data/store';
import { useAccount, useStore } from '../../data/StoreProvider';
import { Button, Dialog, makeStyles, space, Text, useTheme } from '../../ui';
import { useFormsContext } from '../items/FormsProvider';
import { useNavigationContext } from '../navigation/NavigationProvider';
import { Problem, useAction } from './parts';

/** What is known when the question opens. */
interface Asked {
  /** Something had to be sent first. */
  hadUnsent: boolean;
  /** Changes that the server doesn't have. */
  unsent: number;
  /** Whether the backup from before connecting is still here. */
  olderBackup: boolean;
}

/** Deletes what is on this device, so that the app starts from the beginning. */
export function DeleteData({ connection }: { connection: DeviceConnection }) {
  const styles = useStyles();
  const { phone } = useTheme();
  const { server } = useAccount();
  const store = useStore();
  const { leave } = useFormsContext();
  const { jump } = useNavigationContext();
  const opening = useAction();
  const { error, busy, run } = useAction();
  const [asked, setAsked] = useState<Asked>();
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const synced = server !== undefined;

  const ask = () =>
    opening.run(async () => {
      const [unsent, older] = await Promise.all([connection.unsent(), connection.savedBackup()]);
      setAsked({ hadUnsent: unsent > 0, unsent, olderBackup: older !== undefined });
      setSaved(false);
      setOpen(true);
    });
  const saveBackup = () =>
    run(async () => {
      await connection.saveBackup();
      setSaved(true);
    }, 'The backup wasn’t saved.');
  const sync = () =>
    run(async () => {
      await store.sync();
      const unsent = await connection.unsent();
      setAsked((before) => before && { ...before, unsent });
      if (unsent > 0) throw new Error(whyNotSent(await store.status()));
    });
  const remove = () =>
    run(async () => {
      await connection.deleteData();
      jump('index'); // Where the app opens again.
    }, 'Nothing was deleted.');

  const { hadUnsent = false, unsent = 0, olderBackup = false } = asked ?? {};
  const waiting = synced && unsent > 0;
  const safeFirst = synced ? waiting : !saved;
  const strong = waiting
    ? `${unsent} ${unsent === 1 ? 'change wasn’t' : 'changes weren’t'} sent to the server yet. ${unsent === 1 ? 'It' : 'They'} would be lost.`
    : saved && !synced
      ? 'Check that the backup file is where you saved it.'
      : undefined;
  return (
    <View style={styles.section}>
      <View>
        <Text type="bodyStrong">Delete data</Text>
        <Text color="inkMuted">{synced ? 'Only here. Your server and your other devices keep it.' : 'Everything on this device, to start from the beginning.'}</Text>
      </View>
      <Button label={synced ? 'Delete from this device' : 'Delete data'} disabled={opening.busy} onPress={() => leave(() => void ask())} />
      <Problem text={opening.error} />
      <Dialog
        open={open}
        wide
        title={synced ? 'Delete your data from this device?' : 'Delete everything on this device?'}
        text={
          synced
            ? 'Your server and your other devices keep it. You are signed out here, and Love starts from the beginning.'
            : `This deletes your incomes, expenses, taxes and AutoInvest, ${olderBackup ? 'the connected apps with their keys, and the backup from before you connected' : 'and the connected apps with their keys'}. It can’t be undone.`
        }
        details={
          <>
            {synced && olderBackup && <Text color="inkSoft">The backup from before you connected is only here, so it is deleted for good.</Text>}
            {!synced && <Text color="inkSoft">Backup files that you saved stay. They don’t include connected apps, such as Trading 212. Nothing changes in those apps.</Text>}
            {strong !== undefined && (
              <Text role="status" type="bodyStrong">
                {strong}
              </Text>
            )}
            <Problem text={error} />
          </>
        }
        onClose={() => !busy && setOpen(false)}
      >
        {/* It stays after it is done. Otherwise the button that deletes takes its place, under a second tap. */}
        {(!synced || hadUnsent) && (
          <Button
            label={synced ? 'Sync now' : saved ? 'Save it again' : 'Save a backup first'}
            look={safeFirst ? 'main' : 'quiet'}
            wide={phone}
            disabled={busy}
            onPress={() => void (synced ? sync() : saveBackup())}
          />
        )}
        <Button
          label={waiting ? 'Delete anyway' : synced ? 'Delete from this device' : 'Delete everything'}
          look={safeFirst ? 'quiet' : 'main'}
          wide={phone}
          disabled={busy}
          onPress={() => void remove()}
        />
        <Button label="Cancel" wide={phone} disabled={busy} onPress={() => setOpen(false)} />
      </Dialog>
    </View>
  );
}

function whyNotSent(status: Status): string {
  if (status.kind === 'signedOut') return 'The server signed you out. Close this and sign in again first.';
  if (status.kind === 'failed') return `Sync failed: ${status.message}.`;
  return 'There is no connection to the server. Try again later.';
}

const useStyles = makeStyles(({ colors }) => ({
  section: { gap: space[12], paddingTop: space[16], borderTopWidth: 1, borderColor: colors.line },
}));
