// Builds everything into dist: server.cjs, and the web app next to it in dist/web.
import { rm } from 'node:fs/promises';
import { join } from 'node:path';

import { build } from 'esbuild';

import { root, run } from './run.mjs';

const dist = join(root, 'dist');
await rm(dist, { recursive: true, force: true });
await Promise.all([
  run('pnpm', ['exec', 'expo', 'export', '--platform', 'web', '--output-dir', join(dist, 'web')], { cwd: join(root, 'apps/app') }),
  // All packages go into the one file, so running it needs only Node.
  build({
    entryPoints: [join(root, 'server/src/main.ts')],
    outfile: join(dist, 'server.cjs'),
    bundle: true,
    platform: 'node',
    target: 'node24',
    sourcemap: true,
    external: ['pg-native'], // An optional part of pg that we don't use.
    logLevel: 'warning',
  }),
]);
console.log('Built dist');
