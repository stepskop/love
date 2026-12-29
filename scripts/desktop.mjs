// Builds the desktop app for this computer. On a Mac that is Love.app. More options go to Tauri: pnpm desktop --bundles dmg
import { join } from 'node:path';

import { build } from 'esbuild';

import { root, run } from './run.mjs';

const desktop = join(root, 'apps/desktop');
const dist = join(desktop, 'dist');
await Promise.all([
  run('pnpm', ['exec', 'expo', 'export', '--platform', 'web', '--output-dir', join(dist, 'web')], { cwd: join(root, 'apps/app') }),
  build({ entryPoints: [join(desktop, 'src/bridge.ts')], outfile: join(dist, 'bridge.js'), bundle: true, format: 'iife', target: 'safari16', logLevel: 'warning' }),
]);
await run('pnpm', ['exec', 'tauri', 'build', ...process.argv.slice(2)], { cwd: desktop });
console.log(`Built ${join(desktop, 'src-tauri/target/release/bundle')}`);
