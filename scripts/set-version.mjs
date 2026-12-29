// Writes the version into the apps before they are built: node scripts/set-version.mjs 1.2.0
// Only the action "Release" uses it, and doesn't commit what it changes.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { root } from './run.mjs';

const version = process.argv[2] ?? '';
const parts = /^(\d+)\.(\d{1,2})\.(\d{1,2})$/.exec(version)?.slice(1).map(Number);
if (!parts) {
  console.error('Write the version as three numbers, such as 1.2.0');
  process.exit(1);
}
const [major, minor, patch] = parts;

async function change(path, edit) {
  const file = join(root, path);
  const content = JSON.parse(await readFile(file, 'utf8'));
  edit(content);
  await writeFile(file, `${JSON.stringify(content, null, 2)}\n`);
}

await change('apps/desktop/src-tauri/tauri.conf.json', (desktop) => (desktop.version = version));
await change('apps/app/app.json', ({ expo }) => {
  expo.version = version;
  // Android compares this number, and refuses to install a lower one over a higher one.
  expo.android.versionCode = major * 10_000 + minor * 100 + patch;
});
