import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { FakeFakturoid } from '../packages/connections/src/fakturoid.fake';

export { FAKTUROID_KEYS, fakeInvoice } from '../packages/connections/src/fakturoid.fake';

/** The made-up Fakturoid, at an address. A status of 0 breaks the connection. */
export class FakturoidServer extends FakeFakturoid {
  readonly #server: Server;

  private constructor() {
    super();
    this.#server = createServer(async (request, response) => {
      let body = '';
      for await (const part of request) body += part;
      const { method = '', url = '' } = request;
      const headers = Object.fromEntries(Object.entries(request.headers).map(([name, value]) => [name, String(value)]));
      const [status, answer] = this.answer({ method, url, headers, body });
      if (status === 0) return void request.socket.destroy();
      response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer));
    });
  }

  static async start(): Promise<FakturoidServer> {
    const fake = new FakturoidServer();
    await new Promise<void>((resolve) => fake.#server.listen(0, '127.0.0.1', resolve));
    return fake;
  }

  get url() {
    return `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`;
  }

  stop() {
    this.#server.closeAllConnections();
    this.#server.close();
  }
}
