import { useEffect, useState } from 'react';
import { Modal, View } from 'react-native';

import type { BothHaveData, DeviceConnection, Opened, SignUp } from '../../data/connection';
import type { FirstSync } from '../../data/local';
import { toServerAddress } from '../../data/server-address';
import { messageOf } from '../../data/StoreProvider';
import { Button, ChoiceCard, Field, makeStyles, RadioCards, space, TabSwitch, Text } from '../../ui';
import { AccountPage } from './AccountPage';
import { dayOf } from './days';
import { SignInCard } from './SignInCard';

/** The server that is run for people who don't want their own. There is none yet, so nobody can choose it. */
const HOSTED = process.env.EXPO_PUBLIC_HOSTED_URL;

const DELETED = {
  everything: 'Everything on this device is deleted.',
  here: 'The data is deleted from this device. Your server still has it.',
  both: 'Your data is deleted from this device and the server.',
};

interface StartPageProps {
  connection: DeviceConnection;
  deleted?: Extract<Opened, { kind: 'start' }>['deleted'];
}

/** The first screen on a phone or a computer, also after deleting everything. */
export function StartPage({ connection, deleted }: StartPageProps) {
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string>();
  if (connecting) return <ConnectFlow connection={connection} onBack={() => setConnecting(false)} />;
  return (
    <AccountPage title="Where should your data live?" done={deleted && DELETED[deleted]}>
      <Choices onHere={() => connection.startHere().catch((reason) => setError(messageOf(reason)))} onServer={() => setConnecting(true)} />
      {error !== undefined && (
        <Text role="alert" color="loss">
          {error}
        </Text>
      )}
      <Text color="inkMuted">You can change this later in Settings.</Text>
    </AccountPage>
  );
}

function Choices({ onHere, onServer }: { onHere(): void; onServer(): void }) {
  const styles = useStyles();
  useEffect(() => void setTimeout(onHere, 3000), []);
  return (
    <View style={styles.choices}>
      <ChoiceCard icon="device" name="Only on this device" detail="No account, no internet needed." onPress={onHere} />
      <ChoiceCard icon="server" name="On this device and a server" detail="Syncs your computer and phone. Still works offline." onPress={onServer} />
    </View>
  );
}

interface ConnectFlowProps {
  connection: DeviceConnection;
  /** The account to sign in to again. */
  known?: { server: string; email: string };
  onBack(): void;
  onDone?(): void;
}

/** From Settings, over the app. */
export function ConnectWindow(props: ConnectFlowProps) {
  return (
    <Modal visible animationType="slide" onRequestClose={props.onBack} aria-label="Connect to a server">
      <ConnectFlow {...props} />
    </Modal>
  );
}

/** Finds the server, signs in, and asks what to do if both places have data. */
export function ConnectFlow({ connection, known, onBack, onDone }: ConnectFlowProps) {
  const [host, setHost] = useState<'hosted' | 'own'>(HOSTED && (!known || known.server === HOSTED) ? 'hosted' : 'own');
  const [address, setAddress] = useState(known?.server ?? '');
  const [creating, setCreating] = useState(false);
  const [both, setBoth] = useState<BothHaveData>();
  const server = host === 'hosted' ? HOSTED : toServerAddress(address)?.url;
  const { signUp, problem } = useServer(connection, server);

  if (both) {
    const back = () => {
      connection.cancel();
      setBoth(undefined);
    };
    return <FirstSyncPage both={both} onBack={back} onChoose={(how) => connection.choose(how).then(onDone)} />;
  }
  const onlyFirst = signUp === 'first';
  const create = onlyFirst || (creating && signUp !== 'nobody');
  return (
    <AccountPage
      title={create ? 'Create an account' : 'Connect to a server'}
      intro={onlyFirst ? 'This server has no account yet. The first one is yours.' : undefined}
      onBack={onBack}
    >
      <SignInCard
        email={known?.email}
        creating={create}
        blocked={signUp === undefined}
        onSubmit={async (input) => {
          const both = await connection.connect(server!, input, create);
          if (both) setBoth(both);
          else onDone?.();
        }}
        onSwap={signUp === 'anyone' ? () => setCreating(!creating) : undefined}
      >
        {HOSTED !== undefined && (
          <>
            <TabSwitch<'hosted' | 'own'>
              label="Server"
              value={host}
              options={[
                { value: 'hosted', label: 'Hosted for you' },
                { value: 'own', label: 'My own server' },
              ]}
              onChange={setHost}
            />
            <Text color="inkMuted">{host === 'hosted' ? 'We run it for you, with nothing to set up.' : 'You run it, so your data stays with you.'}</Text>
          </>
        )}
        {host === 'own' && <ServerField value={address} onChange={setAddress} found={signUp !== undefined} problem={problem} autoFocus={!known} />}
      </SignInCard>
    </AccountPage>
  );
}

const LOOK_AFTER_MS = 500;

/** Looks for the server when the typing stops. */
function useServer(connection: DeviceConnection, server: string | undefined): { signUp?: SignUp; problem?: string } {
  const [result, setResult] = useState<{ server: string; signUp?: SignUp; problem?: string }>();
  useEffect(() => {
    if (!server) return;
    let old = false;
    const show = (found: { signUp?: SignUp; problem?: string }) => {
      if (!old) setResult({ server, ...found });
    };
    const timer = setTimeout(() => connection.find(server).then((signUp) => show({ signUp }), (reason) => show({ problem: messageOf(reason) })), LOOK_AFTER_MS);
    return () => {
      old = true;
      clearTimeout(timer);
    };
  }, [connection, server]);
  return result && result.server === server ? result : {};
}

interface ServerFieldProps {
  value: string;
  onChange(value: string): void;
  found: boolean;
  problem?: string;
  autoFocus: boolean;
}

function ServerField({ value, onChange, found, problem, autoFocus }: ServerFieldProps) {
  const [left, setLeft] = useState(false);
  const address = toServerAddress(value);
  // Nobody has finished typing at the first letter.
  const wrong = !address && value.trim() !== '' && (left || !'https://'.startsWith(value.trim().toLowerCase().slice(0, 8)));
  return (
    <Field
      label="Server address"
      kind="url"
      placeholder="https://"
      value={value}
      onChangeText={onChange}
      onLeave={() => setLeft(true)}
      autoFocus={autoFocus}
      error={wrong ? 'Start with https://, or use an address on your home network.' : problem}
      hint={!address ? undefined : !found ? 'Looking for the server…' : address.home ? 'Works at home only. Devices sync when they’re on this network.' : 'Server found'}
    />
  );
}

function FirstSyncPage({ both, onBack, onChoose }: { both: BothHaveData; onBack(): void; onChoose(how: FirstSync): Promise<void> }) {
  const [how, setHow] = useState<FirstSync>('combine');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const now = Date.now();
  const go = () => {
    setBusy(true);
    setError(undefined);
    onChoose(how).catch((reason) => {
      setError(messageOf(reason));
      setBusy(false);
    });
  };
  return (
    <AccountPage title="Both places already have data" intro="What should happen with it?" onBack={onBack}>
      <RadioCards<FirstSync>
        label="What to do with the data"
        value={how}
        onChange={setHow}
        options={[
          { value: 'combine', name: 'Combine both', detail: 'If the same item was changed in both places, the newer change is kept.' },
          { value: 'server', name: 'Use the server’s data', detail: `Replaces what’s on this device. The server was last changed ${dayOf(both.server, now)}.` },
          { value: 'device', name: 'Use this device’s data', detail: `Replaces what’s on the server. This device was last changed ${dayOf(both.device, now)}.` },
        ]}
      />
      <Text color="inkMuted">A backup of this device is saved first. You find it in Settings.</Text>
      {error !== undefined && (
        <Text role="alert" color="loss">
          {error}
        </Text>
      )}
      <Button label="Continue" look="main" wide disabled={busy} onPress={go} />
    </AccountPage>
  );
}

const useStyles = makeStyles(() => ({ choices: { gap: space[12] } }));
