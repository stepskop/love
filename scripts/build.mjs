// Builds the web app, puts it inside the Go program, and writes bin/loved.
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

import { exe, root, run } from './run.mjs';

const built = join(root, 'apps/app/dist');
const embedded = join(root, 'server/internal/web/dist');

await run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', 'dist'], { cwd: join(root, 'apps/app') });

// Tell the service worker which files to keep. Its version changes whenever one of them does.
const files = (await readdir(built, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && !['sw.js', 'metadata.json'].includes(entry.name))
  .map((entry) => join(entry.parentPath, entry.name))
  .sort();
const hash = createHash('sha256');
for (const file of files) hash.update(relative(built, file)).update(await readFile(file));
const addresses = files.map((file) => '/' + relative(built, file).split(sep).join('/').replace(/^index\.html$/, ''));

const worker = join(built, 'sw.js');
const source = (await readFile(worker, 'utf8'))
  .replace("'__VERSION__'", () => JSON.stringify(`love-${hash.digest('hex').slice(0, 16)}`))
  .replace("['__FILES__']", () => JSON.stringify(addresses));
await writeFile(worker, source);

await rm(embedded, { recursive: true, force: true });
await cp(built, embedded, { recursive: true });
await writeFile(join(embedded, '.gitkeep'), '');

await mkdir(join(root, 'bin'), { recursive: true });
await run('go', ['build', '-o', join(root, `bin/loved${exe}`), './cmd/loved'], { cwd: join(root, 'server') });
console.log(`Built bin/loved${exe}`);
