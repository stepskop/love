// Sets a new password in the development database: pnpm reset-password me@example.com
// pnpm dev must be running, because it starts the database.
import { DEV_DATABASE } from './postgres.mjs';
import { run } from './run.mjs';

await run('pnpm', ['exec', 'tsx', 'server/src/main.ts', 'reset-password', ...process.argv.slice(2)], { env: { DATABASE_URL: DEV_DATABASE } });
