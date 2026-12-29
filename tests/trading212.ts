import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { answerLikeYahoo } from './yahoo';

/** What the person copies from Trading 212. Made up. */
export const TRADING_212_KEYS = { key: 'made-up-key', secret: 'made-up-secret' };
const ACCEPTED = `Basic ${btoa(`${TRADING_212_KEYS.key}:${TRADING_212_KEYS.secret}`)}`;

const position = (ticker: string, name: string, currentValue: number, totalCost: number) => ({
  instrument: { ticker, name, isin: 'XX0000000000', currency: 'EUR' },
  quantity: 1,
  walletImpact: { currency: 'EUR', currentValue, totalCost, unrealizedProfitLoss: currentValue - totalCost },
});
const paid = (reference: string, amount: number) => ({ reference, amount, type: 'DEPOSIT', currency: 'EUR', dateTime: '2026-01-05T10:00:00Z' });

/** Answers like Trading 212 with a made-up portfolio, like the Czech National Bank, and like Yahoo Finance. */
export class FakeTrading212 {
  /** Every request, also the refused ones. */
  asked: string[] = [];
  /** Answers everything with this status. */
  broken: number | undefined;
  /** Every request to Yahoo Finance. */
  askedYahoo: string[] = [];
  yahooWorks = true;
  /** Of the Czech National Bank. Undefined when it doesn't answer. */
  euro: number | undefined = 24.5;
  total = 10_000;
  cash = 250;
  positions = [
    position('WRLDd_EQ', 'World shares', 6000, 5000),
    position('EURPd_EQ', 'Europe shares', 2000, 2100),
    position('GOLDd_EQ', 'Gold', 1000, 900),
    position('BNDSd_EQ', 'Bonds', 500, 500),
    position('ENRG_US_EQ', 'Energy company', 250, 200),
  ];
  readonly #server: Server;

  private constructor() {
    this.#server = createServer((request, response) => {
      const [status, body] = this.#answer(request);
      response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    });
  }

  static async start(): Promise<FakeTrading212> {
    const fake = new FakeTrading212();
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

  #answer({ url = '', headers }: IncomingMessage): [number, unknown] {
    const path = url.replace(/^\/api\/v0\/equity\//, '').replace(/\?.*/, '');
    if (path === '/cnbapi/exrates/daily') {
      return this.euro === undefined ? [503, {}] : [200, { rates: [{ validFor: '2026-12-28', order: 249, country: 'EMU', currency: 'euro', amount: 1, currencyCode: 'EUR', rate: this.euro }] }];
    }
    if (/^\/v\d\/finance\//.test(path)) {
      this.askedYahoo.push(path.split('/').at(-1)!);
      return this.yahooWorks ? answerLikeYahoo(new URL(url, this.url)) : [429, {}];
    }
    this.asked.push(path);
    if (this.broken !== undefined) return [this.broken, {}];
    if (headers.authorization !== ACCEPTED) return [401, {}];
    switch (path) {
      case 'account/summary':
        return [200, { currency: 'EUR', id: 1, totalValue: this.total, cash: { availableToTrade: this.cash, reservedForOrders: 0, inPies: 0 } }];
      case 'positions':
        return [200, this.positions];
      case 'history/transactions':
        return [200, { items: [paid('second', 3000), paid('first', 6000)], nextPagePath: null }];
      case 'history/dividends':
        return [200, { items: [{ reference: 'dividend', amount: 12.4, currency: 'EUR', type: 'ORDINARY' }], nextPagePath: null }];
      default:
        return [404, {}];
    }
  }
}
