import { useRef, useState } from 'react';
import { View } from 'react-native';

import type { Connection } from '../../data/connection';
import { whyNotSynced } from '../../data/describe';
import { useAccount, useStore } from '../../data/StoreProvider';
import { Button, Dialog, Field, makeStyles, RadioCards, space, Text, useTheme } from '../../ui';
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

/** `everything` is a device without a server. */
type From = 'everything' | 'device' | 'server' | 'both';

/** A second press on "Continue" lands on the button that deletes. Where a password is needed, that one is off at first. */
const SECOND_PRESS_MS = 600;

/** Deletes everything on this device, on the server, or both. In a browser there is only the server. */
export function DeleteData({ connection }: { connection: Connection }) {
  const styles = useStyles();
  const { phone } = useTheme();
  const { server } = useAccount();
  const store = useStore();
  const { leave } = useFormsContext();
  const { jump } = useNavigationContext();
  const opening = useAction();
  const { error, busy, run, clear } = useAction();
  const [asked, setAsked] = useState<Asked>();
  const [step, setStep] = useState<'pick' | 'ask'>();
  const [picked, setPicked] = useState<Exclude<From, 'everything'>>('device');
  const [saved, setSaved] = useState(false);
  const [password, setPassword] = useState('');
  /** The server's data was just deleted, and this device kept its copy. */
  const [kept, setKept] = useState(false);
  const continuedAt = useRef(0);
  const inBrowser = connection.on === 'browser';
  const synced = server !== undefined;
  const from: From = inBrowser ? 'server' : synced ? picked : 'everything';
  const needsPassword = from === 'server' || from === 'both';

  const open = () =>
    opening.run(async () => {
      if (connection.on === 'device') {
        const [unsent, older] = await Promise.all([connection.unsent(), connection.savedBackup()]);
        setAsked({ hadUnsent: unsent > 0, unsent, olderBackup: older !== undefined });
      }
      setSaved(false);
      setPassword('');
      setPicked('device');
      clear();
      setStep(synced ? 'pick' : 'ask');
    });
  const close = () => !busy && setStep(undefined);
  const saveBackup = () =>
    run(async () => {
      await connection.saveBackup();
      setSaved(true);
    }, 'The backup wasn’t saved.');
  const sync = () =>
    run(async () => {
      if (connection.on !== 'device') return;
      await store.sync();
      const unsent = await connection.unsent();
      setAsked((before) => before && { ...before, unsent });
      if (unsent > 0) throw new Error(whyNotSynced(await store.status()));
    });
  const remove = () => {
    if (!needsPassword && Date.now() - continuedAt.current < SECOND_PRESS_MS) return;
    if (from === 'device' || from === 'everything') {
      return run(async () => {
        if (connection.on === 'device') await connection.deleteData();
        jump('index'); // Where the app opens again.
      }, 'Nothing was deleted.');
    }
    // These say themselves what was deleted.
    return run(async () => {
      if (connection.on === 'browser') await connection.deleteOnServer(password);
      else await connection.deleteOnServer(password, from === 'both');
      setStep(undefined);
      if (from === 'both' || inBrowser) jump('index');
      else setKept(true);
    });
  };

  const { hadUnsent = false, unsent = 0, olderBackup = false } = asked ?? {};
  // Where the last copy could go, a backup comes first.
  const offersBackup = inBrowser || from === 'everything' || from === 'both';
  const waiting = from === 'device' && unsent > 0;
  const safeFirst = offersBackup ? !saved : waiting;
  const strong = waiting
    ? `${unsent} ${unsent === 1 ? 'change wasn’t' : 'changes weren’t'} sent to the server yet. ${unsent === 1 ? 'It' : 'They'} would be lost.`
    : saved && offersBackup
      ? 'Check that the backup file is where you saved it.'
      : undefined;
  const words = wordsFor(from, inBrowser, olderBackup);
  const blocked = busy || (needsPassword && password === '');
  return (
    <View style={styles.section}>
      <View>
        <Text type="bodyStrong">Delete data</Text>
        <Text color="inkMuted">{inBrowser ? 'Everything on the server. Your account stays.' : synced ? 'On this device, on the server, or both.' : 'Everything on this device, to start from the beginning.'}</Text>
      </View>
      <Button label="Delete data" disabled={opening.busy} onPress={() => leave(() => void open())} />
      {kept && !synced && <Text role="status">Your data is deleted from the server. This device still has it.</Text>}
      <Problem text={opening.error} />
      {step === 'pick' ? (
        <Dialog
          open
          wide
          title={WHERE}
          details={
            <RadioCards<typeof picked>
              edged
              label={WHERE}
              value={picked}
              onChange={setPicked}
              options={[
                { value: 'device', name: 'Only from this device', detail: 'The server and your other devices keep it.' },
                { value: 'server', name: 'Only from the server', detail: 'This device keeps its copy and stops syncing.' },
                { value: 'both', name: 'From both', detail: 'You start over. Your other devices keep their copies.' },
              ]}
            />
          }
          onClose={close}
        >
          <Button
            label="Continue"
            look="main"
            wide={phone}
            onPress={() => {
              continuedAt.current = Date.now();
              setStep('ask');
            }}
          />
          <Button label="Cancel" wide={phone} onPress={close} />
        </Dialog>
      ) : (
        <Dialog
          open={step === 'ask'}
          wide
          title={words.title}
          text={words.text}
          details={
            <>
              {words.more !== undefined && <Text color="inkSoft">{words.more}</Text>}
              {strong !== undefined && (
                <Text role="status" type="bodyStrong">
                  {strong}
                </Text>
              )}
              {needsPassword && (
                <Field label="Your password for this account" kind="password" autoComplete="current-password" value={password} onChangeText={setPassword} disabled={busy} />
              )}
              <Problem text={error} />
            </>
          }
          onClose={close}
        >
          {/* It stays after it is done. Otherwise the button that deletes takes its place, under a second tap. */}
          {(offersBackup || (from === 'device' && hadUnsent)) && (
            <Button
              label={!offersBackup ? 'Sync now' : saved ? 'Save it again' : 'Save a backup first'}
              look={safeFirst ? 'main' : 'quiet'}
              wide={phone}
              disabled={busy}
              onPress={() => void (offersBackup ? saveBackup() : sync())}
            />
          )}
          <Button label={waiting ? 'Delete anyway' : words.yes} look={safeFirst ? 'quiet' : 'main'} wide={phone} disabled={blocked} onPress={() => void remove()} />
          <Button label="Cancel" wide={phone} disabled={busy} onPress={close} />
        </Dialog>
      )}
    </View>
  );
}

const WHERE = 'Where do you want to delete your data?';

function wordsFor(from: From, inBrowser: boolean, olderBackup: boolean): { title: string; text: string; more?: string; yes: string } {
  const all = `This deletes your incomes, expenses, taxes and invest plan, ${olderBackup ? 'the connected apps with their keys, and the backup from before you connected' : 'and the connected apps with their keys'}. It can’t be undone.`;
  switch (from) {
    case 'everything':
      return {
        title: 'Delete everything on this device?',
        text: all,
        more: 'Backup files that you saved stay. They don’t include connected apps. Nothing changes in those apps.',
        yes: 'Delete everything',
      };
    case 'device':
      return {
        title: 'Delete your data from this device?',
        text: 'Your server and your other devices keep it. You are signed out here, and Love starts from the beginning.',
        more: olderBackup ? 'The backup from before you connected is only here, so it is deleted for good.' : undefined,
        yes: 'Delete from this device',
      };
    case 'server':
      return {
        title: 'Delete your data from the server?',
        text: 'This deletes your incomes, expenses, taxes and invest plan there, and the connected apps with their keys. It can’t be undone.',
        more: inBrowser
          ? 'Phones and computers with the Love app keep their copies and are signed out. Your account stays, so you can sign in and start again.'
          : 'This device and your other devices keep their copies, but they are signed out and stop syncing. Your account stays, so you can connect again.',
        yes: 'Delete from the server',
      };
    case 'both':
      return {
        title: 'Delete your data here and on the server?',
        text: all,
        more: 'Your other devices keep their copies and are signed out. Your account stays, so you can connect again.',
        yes: 'Delete from both',
      };
  }
}

const useStyles = makeStyles(({ colors }) => ({
  section: { gap: space[12], paddingTop: space[16], borderTopWidth: 1, borderColor: colors.line },
}));
