// Starts the server and the app together. Open http://localhost:8080.
//
// To test on a phone in the same Wi-Fi, pass this computer's address: npm run dev -- --phone 192.168.1.20
// Everyone in that network can then reach the test data, because there is no sign-in yet.
import { join } from 'node:path';

import { root, start } from './run.mjs';

const at = process.argv.indexOf('--phone');
const phone = at === -1 ? undefined : process.argv[at + 1];
if (at !== -1 && !phone) {
  console.error('Add the address of this computer: npm run dev -- --phone 192.168.1.20');
  process.exit(1);
}
const env = phone && { EXPO_PUBLIC_SERVER_URL: `http://${phone}:8080` };
const listen = phone ? '0.0.0.0:8080' : '127.0.0.1:8080';

const children = [
  start('npx', ['expo', 'start', '--port', '8081'], { cwd: join(root, 'apps/app'), env }),
  start('go', ['run', './cmd/loved', '-addr', listen, '-data', '../data', '-dev', 'http://localhost:8081'], {
    cwd: join(root, 'server'),
  }),
];
for (const child of children) {
  child.on('exit', (code) => {
    for (const other of children) other.kill();
    process.exit(code ?? 0);
  });
}
