import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { startPostgres } from '../scripts/postgres.mjs';

/** Starts one Postgres for all tests. Each test makes its own database in it, see server.ts. */
export default async function setup() {
  const postgres = await startPostgres(mkdtempSync(join(tmpdir(), 'love-postgres-')), {
    keep: false,
    // The data is thrown away, so there is no need to wait until it is safely on the disk.
    flags: ['-c', 'fsync=off', '-c', 'max_connections=300'],
  });
  process.env.TEST_DATABASE_URL = postgres.url;
  return postgres.stop;
}
