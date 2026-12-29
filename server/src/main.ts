// The Love server. It saves and syncs the data, and serves the web app. The settings are in README.md.
import { randomBytes } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';

import { czechNationalBank, servicesAt } from '@love/connections';

import { Accounts } from './accounts';
import { createApp } from './app';
import { ConnectedServices } from './connected';
import { askPassword } from './password';
import { Store } from './store';
import { Vault } from './vault';

const STOP_WITHIN_MS = 3_000;

async function main() {
  const { DATABASE_URL, HOST = '127.0.0.1', PORT = '8080', SIGN_UP, EXPO_ADDRESS, KEY_FILE, TRADING_212_ADDRESS, FAKTUROID_ADDRESS, CNB_ADDRESS } = process.env;
  if (!DATABASE_URL) throw new Error('Set DATABASE_URL, such as postgres://love:password@localhost:5432/love');

  const store = await Store.open(DATABASE_URL, { now: Date.now, randomBytes });
  const accounts = new Accounts(store, SIGN_UP === 'open');

  const [command, email] = process.argv.slice(2);
  if (command !== undefined) {
    if (command !== 'reset-password' || !email) throw new Error('Only this command exists: reset-password me@example.com');
    await accounts.resetPassword(email, await askPassword(`New password for ${email}: `));
    await store.close();
    console.log('The password is changed. Sign in again on every device.');
    return;
  }

  // The build puts the web app next to this program.
  const web = EXPO_ADDRESS ? { address: EXPO_ADDRESS } : { folder: join(dirname(resolve(process.argv[1]!)), 'web') };
  // The other addresses are only for tests.
  const services = new ConnectedServices(store, servicesAt({ trading212: TRADING_212_ADDRESS, fakturoid: FAKTUROID_ADDRESS }), KEY_FILE ? await Vault.open(KEY_FILE) : undefined, czechNationalBank(CNB_ADDRESS));
  const app = await createApp({ store, accounts, services, web });

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, async () => {
      // Lets requests that are being answered finish. A browser can also keep a connection open that it
      // never used, and that one would hold the server for as long as it likes.
      setTimeout(() => app.server.closeAllConnections(), STOP_WITHIN_MS).unref();
      await app.close();
      await store.close();
    });
  }
  await app.listen({ host: HOST, port: Number(PORT) });
  console.log(`Love is running on http://${HOST}:${PORT}`);
  if (!(await store.hasAccounts())) console.log('It has no account yet. Open it and create yours, before someone else who can reach it does.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
