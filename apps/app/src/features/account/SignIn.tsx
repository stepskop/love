import { usePathname } from 'expo-router';
import { useState } from 'react';
import { Modal } from 'react-native';

import type { BrowserConnection, SignUp } from '../../data/connection';
import { AccountPage } from './AccountPage';
import { InvitedPage } from './InvitedPage';
import { SignInCard } from './SignInCard';

/** In a browser, before anything of the app is shown. */
export function SignInPage({ signUp, connection }: { signUp: SignUp; connection: BrowserConnection }) {
  const [creating, setCreating] = useState(signUp === 'first');
  const code = usePathname().match(/^\/invite\/([^/]+)$/)?.[1];
  const [hasAccount, setHasAccount] = useState(false);
  if (code !== undefined && !hasAccount) return <InvitedPage code={code} connection={connection} onSignIn={() => setHasAccount(true)} />;
  return (
    <AccountPage title={creating ? 'Create an account' : 'Sign in'} intro={creating && signUp === 'first' ? 'This server has no account yet. The first one is yours.' : undefined}>
      <SignInCard
        // A password that was typed to sign in isn't the one for a new account.
        key={String(creating)}
        creating={creating}
        onSubmit={creating ? connection.createAccount : connection.signIn}
        onSwap={signUp === 'anyone' ? () => setCreating(!creating) : undefined}
      />
    </AccountPage>
  );
}

/** Over the app in a browser, when the session ended while it was open. What was typed there stays. */
export function SignInWindow({ email, connection }: { email: string; connection: BrowserConnection }) {
  return (
    <Modal visible animationType="none" aria-label="Sign in again">
      <AccountPage title="Sign in again" intro="You were signed out. What you typed is still here.">
        <SignInCard email={email} creating={false} onSubmit={connection.signIn} />
      </AccountPage>
    </Modal>
  );
}
