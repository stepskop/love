import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const LOVED = join(import.meta.dirname, '..', 'bin', process.platform === 'win32' ? 'loved.exe' : 'loved');

/** The real server program, with its own empty data folder. It can be stopped and started again. */
export class TestServer {
  #process: ChildProcess | undefined;
  readonly #data = mkdtempSync(join(tmpdir(), 'love-test-'));

  private constructor(readonly port: number) {}

  static async start(): Promise<TestServer> {
    const server = new TestServer(await freePort());
    await server.start();
    return server;
  }

  get url() {
    return `http://localhost:${this.port}`;
  }

  async start() {
    this.#process = spawn(LOVED, ['-addr', `127.0.0.1:${this.port}`, '-data', this.#data], { stdio: 'ignore' });
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await fetch(`${this.url}/api/v1/changes`).then((r) => r.ok, () => false)) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`The server did not start. Is ${LOVED} built?`);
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
    rmSync(this.#data, { recursive: true, force: true });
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
