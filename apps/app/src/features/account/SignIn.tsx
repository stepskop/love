import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Connection, Opened } from '../../data/connection';
import { messageOf } from '../../data/StoreProvider';
import { Button, Card, Field, Logo, makeStyles, space, Text } from '../../ui';

interface SignInProps {
  signUp: Extract<Opened, { kind: 'signIn' }>['signUp'];
  connection: Connection;
}

const SHORTEST_PASSWORD = 12;

/** Before anything of the app is shown. */
export function SignInPage({ signUp, connection }: SignInProps) {
  const [creating, setCreating] = useState(signUp === 'first');
  return (
    <Frame title={creating ? 'Create an account' : 'Sign in'} intro={creating && signUp === 'first' ? 'This server has no account yet. The first one is yours.' : undefined}>
      <SignInCard
        // A password that was typed to sign in isn't the one for a new account.
        key={String(creating)}
        creating={creating}
        onSubmit={creating ? connection.createAccount : connection.signIn}
        onSwap={signUp === 'anyone' ? () => setCreating(!creating) : undefined}
      />
    </Frame>
  );
}

/** Over the app, when the session ended while it was open. What was typed there stays. */
export function SignInWindow({ email, connection }: SignInProps & { email: string }) {
  return (
    <Modal visible animationType="none" aria-label="Sign in again">
      <Frame title="Sign in again" intro="You were signed out. What you typed is still here.">
        <SignInCard email={email} creating={false} onSubmit={connection.signIn} />
      </Frame>
    </Modal>
  );
}

function Frame({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  const styles = useStyles();
  const { top, bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: top + space[28], paddingBottom: bottom + space[28] }]} keyboardShouldPersistTaps="handled">
        <View style={styles.content}>
          <View style={styles.brand}>
            <Logo size={34} />
            <Text type="heading" role="none">
              Love
            </Text>
          </View>
          <View style={styles.title}>
            <Text type="title">{title}</Text>
            {intro !== undefined && <Text color="inkMuted">{intro}</Text>}
          </View>
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

interface SignInCardProps {
  email?: string;
  creating: boolean;
  onSubmit: Connection['signIn'];
  /** Changes between signing in and creating an account. */
  onSwap?(): void;
}

function SignInCard({ email: known = '', creating, onSubmit, onSwap }: SignInCardProps) {
  const styles = useStyles();
  const [email, setEmail] = useState(known);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const ready = /.+@.+\..+/.test(email) && password.length >= (creating ? SHORTEST_PASSWORD : 1) && !busy;

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit({ email, password });
    } catch (reason) {
      setError(messageOf(reason));
      setBusy(false);
    }
  };
  return (
    <Card>
      {/* A real form, so that password managers offer to save the password. */}
      <View role="form" style={styles.form}>
        <Field label="Email" kind="email" autoComplete="email" value={email} onChangeText={setEmail} autoFocus={known === ''} onSubmit={() => void submit()} />
        <Field
          label="Password"
          kind="password"
          autoComplete={creating ? 'new-password' : 'current-password'}
          hint={creating ? `At least ${SHORTEST_PASSWORD} characters.` : undefined}
          value={password}
          onChangeText={setPassword}
          autoFocus={known !== ''}
          onSubmit={() => void submit()}
        />
        {error !== undefined && (
          <Text role="alert" color="loss">
            {error}
          </Text>
        )}
        <Button label={creating ? 'Create account' : 'Sign in'} look="main" wide disabled={!ready} onPress={() => void submit()} />
        {onSwap && (
          <View style={styles.swap}>
            <Button label={creating ? 'I already have an account' : 'Create an account'} look="text" disabled={busy} onPress={onSwap} />
          </View>
        )}
      </View>
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  screen: { flex: 1, backgroundColor: colors.page },
  page: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: space[16] },
  content: { width: '100%', maxWidth: 460, gap: space[20] },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  title: { gap: space[4] },
  form: { gap: space[20] },
  swap: { flexDirection: 'row', justifyContent: 'center' },
}));
