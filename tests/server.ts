import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { join } from 'node:path';

import pg from 'pg';

const SERVER = join(import.meta.dirname, '../dist/server.cjs');

/** The real, built server with its own empty database. It can be stopped and started again. */
export class TestServer {
  #process: ChildProcess | undefined;
  readonly #name = `love_${randomBytes(8).toString('hex')}`;

  private constructor(readonly port: number) {}

  static async start(): Promise<TestServer> {
    const server = new TestServer(await freePort());
    await admin(`CREATE DATABASE ${server.#name}`);
    await server.start();
    return server;
  }

  get url() {
    return `http://localhost:${this.port}`;
  }

  get databaseUrl() {
    return databaseUrl(this.#name);
  }

  async start() {
    const child = spawn(process.execPath, [SERVER], {
      env: { ...process.env, DATABASE_URL: this.databaseUrl, PORT: String(this.port) },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    this.#process = child;
    for (let attempt = 0; attempt < 200 && child.exitCode === null; attempt++) {
      if (await fetch(`${this.url}/api/v1/state`).then((r) => r.ok, () => false)) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error('The server did not start. Run "pnpm run build" first.');
  }

  async stop() {
    const child = this.#process;
    if (!child || child.exitCode !== null) return;
    await new Promise((resolve) => {
      child.once('exit', resolve);
      child.kill();
    });
  }

  async remove() {
    await this.stop();
    await admin(`DROP DATABASE ${this.#name} WITH (FORCE)`);
  }

  async query<Row extends pg.QueryResultRow>(source: string, values: unknown[] = []): Promise<Row[]> {
    return query<Row>(this.databaseUrl, source, values);
  }
}

const databaseUrl = (name: string) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  url.pathname = name;
  return url.href;
};
const admin = (source: string) => query(process.env.TEST_DATABASE_URL!, source, []);

async function query<Row extends pg.QueryResultRow>(url: string, source: string, values: unknown[]): Promise<Row[]> {
  const client = new pg.Client(url);
  await client.connect();
  try {
    return (await client.query<Row>(source, values)).rows;
  } finally {
    await client.end();
  }
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close(() => (typeof address === 'object' && address ? resolve(address.port) : reject(new Error('No free port'))));
    });
  });
}
