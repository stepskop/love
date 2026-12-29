import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import type { BrowserConnection } from '../../data/connection';
import { messageOf, useAccount } from '../../data/StoreProvider';
import { Button, Card, Text } from '../../ui';
import { useFormsContext } from '../items/FormsProvider';
import { Page } from '../navigation/Page';
import { Problem, useAction } from '../settings/parts';
import { AccountPage } from './AccountPage';
import { SignInCard } from './SignInCard';

/** The invites that this tab asked about before anyone was signed in. After that, their address leads into the app. */
const answered = new Set<string>();

/** What the link of an invite opens. */
export function InvitedPage({ code, connection, onSignIn }: { code: string; connection: BrowserConnection; onSignIn(): void }) {
  const [found, setFound] = useState<{ invite?: { email?: string } }>();
  const [error, setError] = useState<string>();
  const look = () => {
    setError(undefined);
    connection.invite(code).then((invite) => setFound({ invite }), (reason) => setError(messageOf(reason)));
  };
  useEffect(() => {
    answered.add(code);
    look();
  }, [code]);
  if (!found) {
    return (
      <AccountPage title="Your invite" intro={error ?? 'Looking for it…'}>
        {error !== undefined && <Button label="Try again" onPress={look} />}
      </AccountPage>
    );
  }
  const { invite } = found;
  if (!invite) {
    return (
      <AccountPage title="This invite no longer works" intro="It was used, removed or is older than 7 days. Ask the person who sent it for a new one.">
        <Card>
          <Button label="Sign in" look="main" wide onPress={onSignIn} />
        </Card>
      </AccountPage>
    );
  }
  return (
    <AccountPage title="Create an account" intro={`You are invited to Love at ${window.location.host}.`}>
      <SignInCard
        email={invite.email}
        onlyEmail={invite.email === undefined ? undefined : 'The invite is for this email.'}
        creating
        onSubmit={(input) => connection.createAccount({ ...input, invite: code })}
        onSwap={onSignIn}
      />
    </AccountPage>
  );
}

/** The same link while someone is signed in, such as the person who made it. */
export function SignedInInvitePage() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { connection, email } = useAccount();
  const { leave } = useFormsContext();
  const { error, busy, run } = useAction();
  if (connection.on === 'device' || answered.has(code)) return <Redirect href="/" />;
  const signOut = async () => {
    await connection.signOut();
    // Signing out leads to the start of the app.
    window.location.replace(`/invite/${code}`);
  };
  return (
    <Page title="You already have an account">
      <Card>
        <Text>{`You are signed in as ${email}. To create another account with this invite, sign out first.`}</Text>
        <Button label="Sign out" disabled={busy} onPress={() => leave(() => void run(signOut, 'You are still signed in.'))} />
        <Problem text={error} />
      </Card>
    </Page>
  );
}
