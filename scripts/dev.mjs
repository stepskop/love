// Starts Postgres, the server and the app together. Open http://localhost:8080.
//
// To test on a phone in the same Wi-Fi, pass this computer's address: pnpm dev --phone 192.168.1.20
// Everyone in that network can then reach the test data, because there is no sign-in yet.
import { join } from 'node:path';

import { startPostgres } from './postgres.mjs';
import { root, start } from './run.mjs';

const at = process.argv.indexOf('--phone');
const phone = at === -1 ? undefined : process.argv[at + 1];
if (at !== -1 && !phone) {
  console.error('Add the address of this computer: pnpm dev --phone 192.168.1.20');
  process.exit(1);
}

// The data stays in this folder. Delete it to start with an empty database.
const postgres = await startPostgres(join(root, 'data/postgres'), { port: 54329 });

const children = [
  start('pnpm', ['exec', 'expo', 'start', '--port', '8081'], {
    cwd: join(root, 'apps/app'),
    env: phone && { EXPO_PUBLIC_SERVER_URL: `http://${phone}:8080` },
  }),
  start('pnpm', ['exec', 'tsx', 'watch', 'server/src/main.ts'], {
    env: { DATABASE_URL: postgres.url, HOST: phone ? '0.0.0.0' : '127.0.0.1', EXPO_ADDRESS: 'http://localhost:8081' },
  }),
];
let stopping = false;
const stop = async (code) => {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  // Ctrl+C reaches Postgres too, so it may be gone already, and then stop never answers.
  await Promise.race([postgres.stop(), new Promise((resolve) => setTimeout(resolve, 5_000))]);
  process.exit(code);
};
for (const child of children) child.on('exit', (code) => void stop(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => void stop(0));
