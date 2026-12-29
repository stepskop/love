import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import pg from 'pg';

import { FakturoidServer } from './fakturoid';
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
    readonly fakturoid: FakturoidServer,
  ) {}

  /** With one account, unless `account` is false. */
  static async start({ account = true } = {}): Promise<TestServer> {
    const server = new TestServer(await freePort(), await FakeTrading212.start(), await FakturoidServer.start());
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
      env: { ...process.env, DATABASE_URL: this.databaseUrl, PORT: String(this.port), KEY_FILE: this.keyFile, TRADING_212_ADDRESS: this.trading212.url, FAKTUROID_ADDRESS: this.fakturoid.url, CNB_ADDRESS: this.trading212.url, ...env },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    this.#process = child;
    for (let attempt = 0; attempt < 200 && child.exitCode === null; attempt++) {
      if (await fetch(`${this.url}/api/v1/server`).then((r) => r.ok, () => false)) return;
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
    this.trading212.stop();
    this.fakturoid.stop();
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
