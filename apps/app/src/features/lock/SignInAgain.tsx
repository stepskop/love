import type { DeviceConnection } from '../../data/connection';
import { useAccount } from '../../data/StoreProvider';
import { AccountPage } from '../account/AccountPage';
import { SignInCard } from '../account/SignInCard';

/** Proves with the password of the account who this is. Nothing is synced or changed by it. */
export function SignInAgain({ connection, onBack, onDone }: { connection: DeviceConnection; onBack(): void; onDone(): void }) {
  const { email, server } = useAccount();
  return (
    <AccountPage title="Sign in" intro="Then you choose a new PIN." onBack={onBack}>
      <SignInCard
        email={email}
        onlyEmail={`Your account on ${server?.replace(/^https?:\/\//, '')}`}
        creating={false}
        onSubmit={async ({ password }) => {
          await connection.prove(password);
          onDone();
        }}
      />
    </AccountPage>
  );
}
