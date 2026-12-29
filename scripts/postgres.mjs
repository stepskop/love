// Runs a real Postgres for development and tests. pnpm installs it, so nobody has to set one up.
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';

import EmbeddedPostgres from 'embedded-postgres';

export const DEV_PORT = 54329;
const addressOf = (port) => `postgres://love:love@localhost:${port}/postgres`;
export const DEV_DATABASE = addressOf(DEV_PORT);

/**
 * Starts it with its data in this folder. Without a port, it takes a free one.
 * @param {string} folder
 * @param {{ port?: number, keep?: boolean, flags?: string[] }} options
 */
export async function startPostgres(folder, { port, keep = true, flags = [] } = {}) {
  const log = [];
  const postgres = new EmbeddedPostgres({
    databaseDir: folder,
    port: port ?? (await freePort()),
    user: 'love',
    password: 'love',
    persistent: keep,
    // Without this it uses the language of the computer, which can't store every character on Windows.
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    postgresFlags: flags,
    // Postgres refuses to run as root, which some containers do.
    createPostgresUser: process.getuid?.() === 0,
    autoRehydrateSymlinks: true,
    onLog: (line) => log.push(String(line)),
    onError: (error) => log.push(String(error)),
  });
  try {
    if (!existsSync(join(folder, 'PG_VERSION'))) await postgres.initialise();
    await postgres.start();
  } catch (error) {
    throw new Error(`Postgres did not start.\n${log.slice(-20).join('')}`, { cause: error });
  }
  return {
    url: addressOf(postgres.options.port),
    stop: () => postgres.stop(),
  };
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}
