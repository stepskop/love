import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import pg from 'pg';

import { FakeTrading212 } from './trading212';

const SERVER = join(import.meta.dirname, '../dist/server.cjs');

export const ACCOUNT = { email: 'me@example.com', password: 'a good long password' };

/** The real, built server with its own empty database. It can be stopped and started again. */
export class TestServer {
  #process: ChildProcess | undefined;
  readonly #name = `love_${randomBytes(8).toString('hex')}`;
  /** Signs in as the test account. */
  token = '';
  userId = '';
  /** Encrypts the keys of connected apps. */
  readonly keyFile = join(tmpdir(), `${this.#name}.secret`);

  private constructor(
    readonly port: number,
    readonly trading212: FakeTrading212,
  ) {}

  /** With one account, unless `account` is false. */
  static async start({ account = true } = {}): Promise<TestServer> {
    const server = new TestServer(await freePort(), await FakeTrading212.start());
    await admin(`CREATE DATABASE ${server.#name}`);
    await server.start();
    if (account) {
      const answer = await server.post('/account', { ...ACCOUNT, device: true });
      server.token = (await answer.json()).token;
      server.userId = (await server.query<{ id: string }>('SELECT id FROM users'))[0]!.id;
    }
    return server;
  }

  /** What the apps send with every request. */
  get signedIn() {
    return { Authorization: `Bearer ${this.token}` };
  }

  /** Sends it without signing in, unless the headers do. */
  post(path: string, body: unknown, headers: Record<string, string> = {}) {
    return fetch(`${this.url}/api/v1${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  }

  get url() {
    return `http://localhost:${this.port}`;
  }

  get databaseUrl() {
    return databaseUrl(this.#name);
  }

  async start(env: Record<string, string> = {}) {
    const child = spawn(process.execPath, [SERVER], {
      env: { ...process.env, DATABASE_URL: this.databaseUrl, PORT: String(this.port), KEY_FILE: this.keyFile, TRADING_212_ADDRESS: this.trading212.url, CNB_ADDRESS: this.trading212.url, YAHOO_ADDRESS: this.trading212.url, ...env },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    this.#process = child;
    for (let attempt = 0; attempt < 200 && child.exitCode === null; attempt++) {
      if (await fetch(`${this.url}/api/v1/server`).then((r) => r.ok, () => false)) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(child.exitCode === null ? 'The server did not start in 10 seconds.' : 'The server did not start, and wrote why above. Without a build, run "pnpm run build" first.');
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
    this.trading212.stop();
    await rm(this.keyFile, { force: true });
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

/** Playwright and Vitest number them. There are never more at once. */
const WORKERS = 50;
const WORKER = Number(process.env.TEST_PARALLEL_INDEX ?? process.env.VITEST_POOL_ID ?? 0);

/**
 * Below the ports that the system gives to outgoing connections, which start at 32768 on Linux and higher
 * elsewhere. One of those could be taken again before the server listens on it, or while it restarts. Each worker has its own
 * ports for the same reason: a test would take the answers of another worker's server for those of its own.
 */
async function freePort(): Promise<number> {
  for (;;) {
    const port = 20_000 + randomInt(12_000 / WORKERS) * WORKERS + (WORKER % WORKERS);
    if (await isFree(port)) return port;
  }
}

function isFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', () => resolve(false));
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve(true)));
  });
}
