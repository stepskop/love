import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { SignIn } from '../../data/connection';
import { messageOf } from '../../data/StoreProvider';
import { Button, Card, Field, Labelled, makeStyles, space, Text } from '../../ui';

export const SHORTEST_PASSWORD = 12;
export const isEmail = (text: string) => /.+@.+\..+/.test(text);

interface SignInCardProps {
  email?: string;
  /** Why no other email than `email` can be used. */
  onlyEmail?: string;
  creating: boolean;
  /** Fails with the reason. */
  onSubmit(input: SignIn): Promise<void>;
  /** Changes between signing in and creating an account. */
  onSwap?(): void;
  /** Something above the email isn't ready. */
  blocked?: boolean;
  /** Above the email, such as the address of the server. */
  children?: ReactNode;
}

export function SignInCard({ email: known = '', onlyEmail, creating, onSubmit, onSwap, blocked = false, children }: SignInCardProps) {
  const styles = useStyles();
  const [email, setEmail] = useState(known);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const ready = isEmail(email) && password.length >= (creating ? SHORTEST_PASSWORD : 1) && !busy && !blocked;

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit({ email, password });
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      {/* A real form, so that password managers offer to save the password. */}
      <View role="form" style={styles.form}>
        {children}
        {onlyEmail !== undefined ? (
          <Labelled id="only-email" label="Email" hint={onlyEmail}>
            <Text type="bodyStrong">{known}</Text>
          </Labelled>
        ) : (
          <Field label="Email" kind="email" autoComplete="email" value={email} onChangeText={setEmail} autoFocus={known === '' && !children} onSubmit={() => void submit()} />
        )}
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

const useStyles = makeStyles(() => ({
  form: { gap: space[20] },
  swap: { flexDirection: 'row', justifyContent: 'center' },
}));
