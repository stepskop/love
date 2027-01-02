import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DeviceConnection } from '../../data/connection';
import type { System, Ways } from '../../data/lock';
import { messageOf } from '../../data/StoreProvider';
import { Button, FullSize, makeStyles, space, Text } from '../../ui';
import { codeLabel, deviceName } from './words';

interface ForgotPinProps {
  connection: DeviceConnection;
  system: System;
  ways: Ways;
  server?: string;
  askDevice(): Promise<'yes' | 'no' | 'unavailable'>;
  onSignIn(): void;
  /** The device knows who this is. */
  onProven(): void;
  onBack(): void;
}

/** Another way to prove who this is. Only without any, the data has to go. */
export function ForgotPin(props: ForgotPinProps) {
  return (
    <FullSize>
      <Forgot {...props} />
    </FullSize>
  );
}

function Forgot({ connection, system, ways, server, askDevice, onSignIn, onProven, onBack }: ForgotPinProps) {
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const device = deviceName(system);

  const run = (work: () => Promise<void>) => async () => {
    setBusy(true);
    setProblem(undefined);
    try {
      await work();
    } catch (reason) {
      setProblem(messageOf(reason));
      setBusy(false);
    }
  };
  const byDevice = run(async () => {
    const answer = await askDevice();
    if (answer === 'yes') return onProven();
    setBusy(false);
    if (answer === 'unavailable') setProblem('Your device can’t ask you now. Try again in a moment.');
  });
  const remove = run(() => connection.deleteData());

  let words: { title: string; text: string };
  if (deleting) words = { title: `Delete everything on this ${device}?`, text: 'Your incomes, expenses, taxes and invest plan are gone for good, unless you have a backup file.' };
  else if (server) words = { title: TITLE, text: `Sign in to your server again, then choose a new PIN. Nothing on this ${device} gets deleted.` };
  else if (ways.code) words = { title: TITLE, text: `${system === 'windows' ? 'Windows Hello' : codeLabel(system).replace('Use your', 'Your')} lets you choose a new PIN. Nothing gets deleted.` };
  else words = { title: TITLE, text: `This ${device} has no other way to know that it’s you. You can delete everything here, start again and restore a backup.` };
  return (
    <View style={styles.veil}>
      <View role="dialog" aria-label={words.title} style={[styles.box, { paddingBottom: bottom + space[28] }]}>
        <Text type="heading">{words.title}</Text>
        <Text color="inkSoft">{words.text}</Text>
        {problem !== undefined && (
          <Text role="alert" color="loss">
            {problem}
          </Text>
        )}
        <View style={styles.buttons}>
          {deleting ? (
            <Button label="Delete everything" look="main" disabled={busy} onPress={() => void remove()} />
          ) : (
            <>
              {server && <Button label="Sign in" look="main" disabled={busy} onPress={onSignIn} />}
              {/* Also with a server, which may not answer. */}
              {ways.code && <Button label={codeLabel(system)} look={server ? 'quiet' : 'main'} disabled={busy} onPress={() => void byDevice()} />}
              {!server && !ways.code && <Button label="Delete everything" look="main" onPress={() => setDeleting(true)} />}
            </>
          )}
          <Button label="Cancel" disabled={busy} onPress={onBack} />
        </View>
      </View>
    </View>
  );
}

const TITLE = 'Forgot your PIN?';

const useStyles = makeStyles(({ colors, phone }) => ({
  veil: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: phone ? 'flex-end' : 'center', backgroundColor: phone ? colors.veil : undefined },
  box: phone
    ? { width: '100%', gap: space[12], padding: space[20], borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.card }
    : { width: 440, gap: space[12], padding: space[28], borderRadius: 24, backgroundColor: colors.card },
  buttons: { flexDirection: phone ? 'column' : 'row', flexWrap: phone ? 'nowrap' : 'wrap', alignItems: phone ? 'stretch' : 'center', gap: space[12], marginTop: space[8] },
}));
