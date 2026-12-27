// Runs every test. Builds first, because the tests use the real server with the real web app in it.
import { run } from './run.mjs';

await run('npm', ['run', 'build']);
await run('npm', ['run', 'typecheck']);
await run('npx', ['tsc', '-p', 'tests']);
await run('go', ['vet', './...'], { cwd: 'server' });
await run('go', ['test', './...'], { cwd: 'server' });
await run('npx', ['vitest', 'run']);
await run('npx', ['playwright', 'test', '--trace', 'off']);
