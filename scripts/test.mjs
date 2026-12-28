// Runs every test. Builds first, because the tests use the real server with the real web app in it.
import { run } from './run.mjs';

await run('pnpm', ['run', 'build']);
await run('pnpm', ['run', 'typecheck']);
await run('pnpm', ['exec', 'tsc', '-p', 'tests']);
await run('pnpm', ['exec', 'vitest', 'run']);
await run('pnpm', ['exec', 'playwright', 'test', '--trace', 'off']);
