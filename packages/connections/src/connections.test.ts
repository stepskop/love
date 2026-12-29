import { describe, expect, test } from 'vitest';

import { Connections, servicesAt, type SavedConnection, type Shelf } from './index';
import { shortTicker } from './trading212';

const KEYS = { key: 'my-key', secret: 'my-secret' };
const START = Date.UTC(2027, 0, 31, 23, 59);

const position = (ticker: string, name: string, currentValue: number, totalCost: number, currency = 'EUR') => ({
  instrument: { ticker, name, isin: 'XX', currency: 'USD' },
  quantity: 1.5,
  walletImpact: { currency, currentValue, totalCost, unrealizedProfitLoss: currentValue - totalCost },
});
const paid = (reference: string, amount: number, type = 'DEPOSIT', currency = 'EUR') => ({ reference, amount, type, currency, dateTime: '2027-01-01T10:00:00Z' });

/** Trading 212, with a made-up account. */
class Fake {
  summary: unknown = { id: 1, currency: 'EUR', totalValue: 1310.55, cash: { availableToTrade: 10.1, reservedForOrders: 0.2, inPies: 0.25 }, investments: {} };
  positions: unknown = [position('VUSAl_EQ', 'World fund', 300, 320.01), position('SXR8d_EQ', 'Big fund', 1000, 800)];
  transactions: ReturnType<typeof paid>[] = [paid('t2', 200), paid('t1', 1000)];
  dividends = [{ reference: 'd1', amount: 1.1, currency: 'EUR' }];
  /** The page size. */
  size = 50;
  answer: ((url: URL) => Response | undefined) | undefined;
  headers: Record<string, string> = {};
  readonly urls: string[] = [];
  readonly authorization = new Set<string | undefined>();

  async send(address: string, headers: Record<string, string>): Promise<Response> {
    const url = new URL(address);
    this.urls.push(url.pathname.replace('/api/v0/equity/', '') + (url.searchParams.has('cursor') ? ` ${url.searchParams.get('cursor')}` : ''));
    this.authorization.add(headers.Authorization);
    const other = this.answer?.(url);
    if (other) return other;
    const page = <T>(all: T[]) => {
      const from = Number(url.searchParams.get('cursor') ?? 0);
      const next = from + this.size;
      return { items: all.slice(from, next), nextPagePath: next < all.length ? `limit=${this.size}&cursor=${next}` : null };
    };
    const bodies: Record<string, unknown> = {
      'account/summary': this.summary,
      positions: this.positions,
      'history/transactions': page(this.transactions),
      'history/dividends': page(this.dividends),
    };
    return Response.json(bodies[url.pathname.replace('/api/v0/equity/', '')], { headers: this.headers });
  }
}

function setUp() {
  const outside = new Fake();
  const rows = new Map<string, SavedConnection & { keys: Record<string, string> }>();
  const counts = new Map<string, number>();
  const shelf: Shelf = {
    all: async () => [...rows].map(([service, { keys: _, ...row }]) => ({ ...JSON.parse(JSON.stringify(row)), service })),
    keys: async (service) => rows.get(service)?.keys,
    write: async (service, connection, keys = rows.get(service)!.keys) => void rows.set(service, { ...connection, keys }),
    remove: async (service) => void rows.delete(service),
    count: async (service, month) => void counts.set(`${service} ${month}`, (counts.get(`${service} ${month}`) ?? 0) + 1),
    counted: async (service, month) => counts.get(`${service} ${month}`) ?? 0,
  };
  const clock = { now: START, waited: 0 };
  const connections = new Connections(servicesAt(), shelf, {
    send: (url, headers) => outside.send(url, headers),
    now: () => clock.now,
    wait: async (ms) => {
      clock.waited += ms;
      clock.now += ms;
    },
  }, { id: 'bank', get: async () => undefined });
  return { outside, clock, rows, connections, shown: async () => (await connections.list()).find((one) => one.service === 'trading212') };
}

describe('connecting', () => {
  test('gets the portfolio in the smallest unit, with 4 requests', async () => {
    const { connections, outside, shown } = setUp();
    await connections.connect('trading212', KEYS);
    expect(await shown()).toEqual({
      service: 'trading212',
      refreshedAt: START,
      refreshAgainAt: START + 5000,
      requests: 4,
      lastRequests: 4,
      data: {
        currency: 'EUR',
        value: 131055,
        cash: 1055,
        deposited: [{ minor: 120000, currency: 'EUR' }],
        dividends: 110,
        gain: 11055,
        holdings: [
          { id: 'SXR8d_EQ', ticker: 'SXR8', name: 'Big fund', value: 100000, cost: 80000, gain: 20000 },
          { id: 'VUSAl_EQ', ticker: 'VUSA', name: 'World fund', value: 30000, cost: 32001, gain: -2001 },
        ],
      },
    });
    expect([...outside.authorization]).toEqual([`Basic ${btoa('my-key:my-secret')}`]);
  });

  test.each([
    [401, /doesn’t accept this key/],
    [403, /isn’t allowed to read enough/],
    [429, /in 30 seconds/],
    [500, /doesn’t work now/],
    [404, /refused the request \(404\)/],
  ])('says what to do after a %i, saves nothing, and counts the request', async (status, message) => {
    const { connections, outside, rows, shown } = setUp();
    outside.answer = () => new Response('no', { status, headers: { 'x-ratelimit-reset': String(START / 1000 + 30) } });
    await expect(connections.connect('trading212', KEYS)).rejects.toThrow(message);
    expect(rows.size).toBe(0);
    outside.answer = undefined;
    await connections.connect('trading212', KEYS);
    expect((await shown())?.requests).toBe(5);
  });

  test('refuses keys that are not complete, without asking Trading 212', async () => {
    const { connections, outside } = setUp();
    for (const keys of [undefined, {}, { key: 'a' }, { key: 'a', secret: ' ' }, { key: 'a\nb', secret: 'c' }, { key: 1, secret: 'c' }]) {
      await expect(connections.connect('trading212', keys)).rejects.toThrow(/isn’t complete/);
    }
    expect(outside.urls).toEqual([]);
    await connections.connect('trading212', { key: ' my-key ', secret: 'my-secret\n' });
    expect([...outside.authorization]).toEqual([`Basic ${btoa('my-key:my-secret')}`]);
  });

  test('a connection that is lost counts too', async () => {
    const { connections, outside, shown } = setUp();
    await connections.connect('trading212', KEYS);
    outside.answer = () => {
      throw new TypeError('fetch failed');
    };
    await expect(connections.connect('trading212', KEYS)).rejects.toThrow('Trading 212 can’t be reached now. Try again later.');
    expect(await shown()).toMatchObject({ requests: 5, lastRequests: 4 });
  });

  test('never counts something that is missing as 0', async () => {
    const { connections, outside } = setUp();
    const good = { summary: outside.summary, positions: outside.positions };
    for (const bad of [
      { summary: { currency: 'EUR', cash: { availableToTrade: 1 } } },
      { summary: { ...(good.summary as object), totalValue: '12' } },
      { summary: { ...(good.summary as object), cash: {} } },
      { positions: {} },
      { positions: [position('A_US_EQ', 'A', 1, 1, 'USD')] },
      { positions: [{ ...position('A_US_EQ', 'A', 1, 1), walletImpact: { currency: 'EUR', currentValue: 1 } }] },
    ]) {
      Object.assign(outside, good, bad);
      await expect(connections.connect('trading212', KEYS)).rejects.toThrow(/doesn’t understand/);
    }
  });
});

describe('refreshing', () => {
  test('adds only what is new to the history', async () => {
    const { connections, outside, clock, shown } = setUp();
    outside.size = 2;
    outside.transactions = Array.from({ length: 5 }, (_, i) => paid(`t${5 - i}`, 100));
    await connections.connect('trading212', KEYS);
    expect(outside.urls.filter((url) => url.startsWith('history/transactions'))).toEqual(['history/transactions', 'history/transactions 2', 'history/transactions 4']);
    expect(await shown()).toMatchObject({ lastRequests: 6, data: { deposited: [{ minor: 50000 }] } });

    outside.transactions.unshift(paid('t6', 25));
    clock.now += 60_000; // The next month, which has its own count.
    await connections.refresh('trading212');
    expect(await shown()).toMatchObject({ requests: 4, lastRequests: 4, data: { deposited: [{ minor: 52500 }] } });

    // More new ones than fit in a page.
    outside.transactions.unshift(paid('t9', 1), paid('t8', 1), paid('t7', 1));
    clock.now += 60_000;
    await connections.refresh('trading212');
    expect(await shown()).toMatchObject({ requests: 9, lastRequests: 5, data: { deposited: [{ minor: 52800 }] } });
  });

  test('waits when the limit is used up', async () => {
    const { connections, outside, clock, shown } = setUp();
    outside.size = 1;
    outside.headers = { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(START / 1000 + 20) };
    await connections.connect('trading212', KEYS);
    expect(clock.waited).toBe(20_000);
    expect((await shown())?.data.deposited).toEqual([{ minor: 120000, currency: 'EUR' }]);
  });

  test('never sends the key to another address', async () => {
    const { connections, outside } = setUp();
    outside.answer = (url) =>
      url.pathname.endsWith('transactions') && !url.searchParams.has('cursor')
        ? Response.json({ items: [paid('t1', 1)], nextPagePath: 'https://example.com/api/v0/equity/history/transactions?cursor=1' })
        : undefined;
    const send = outside.send.bind(outside);
    const hosts = new Set<string>();
    outside.send = (url, headers) => (hosts.add(new URL(url).host), send(url, headers));
    await connections.connect('trading212', KEYS);
    expect([...hosts]).toEqual(['live.trading212.com']);
  });

  test('does nothing within 5 seconds, also when pressed twice at once', async () => {
    const { connections, outside, clock } = setUp();
    await connections.connect('trading212', KEYS);
    await connections.refresh('trading212');
    expect(outside.urls).toHaveLength(4);
    clock.now += 5000;
    await Promise.all([connections.refresh('trading212'), connections.refresh('trading212')]);
    expect(outside.urls).toHaveLength(8);
  });

  test('keeps the old data when it fails', async () => {
    const { connections, outside, clock, shown } = setUp();
    await connections.connect('trading212', KEYS);
    const before = await shown();
    clock.now += 5000;
    outside.answer = (url) => (url.pathname.endsWith('dividends') ? new Response('', { status: 503 }) : undefined);
    await expect(connections.refresh('trading212')).rejects.toThrow(/Try again later/);
    expect(await shown()).toEqual({ ...before, requests: 8 });
  });

  test('disconnecting forgets everything except the count', async () => {
    const { connections, rows, shown } = setUp();
    await connections.connect('trading212', KEYS);
    await connections.disconnect('trading212');
    expect(rows.size).toBe(0);
    await expect(connections.refresh('trading212')).rejects.toThrow(/isn’t connected/);
    await connections.connect('trading212', KEYS);
    expect((await shown())?.requests).toBe(8);
  });
});

describe('what was deposited', () => {
  const portfolio = async (transactions: ReturnType<typeof paid>[]) => {
    const { connections, outside, shown } = setUp();
    outside.transactions = transactions;
    await connections.connect('trading212', KEYS);
    return (await shown())!.data;
  };

  test('is less what was paid out, whatever its sign, and leaves out fees', async () => {
    const { deposited } = await portfolio([paid('1', 1000), paid('2', -100, 'WITHDRAW'), paid('3', 50, 'WITHDRAW'), paid('4', -20, 'TRANSFER'), paid('5', -5, 'FEE')]);
    expect(deposited).toEqual([{ minor: 83000, currency: 'EUR' }]);
  });

  test('has no gain when some of it was in another currency', async () => {
    const both = await portfolio([paid('1', 1000), paid('2', 25000, 'DEPOSIT', 'CZK')]);
    expect(both.deposited).toEqual([{ minor: 100000, currency: 'EUR' }, { minor: 2500000, currency: 'CZK' }]);
    expect(both).not.toHaveProperty('gain');
    const other = await portfolio([paid('1', 25000, 'DEPOSIT', 'CZK')]);
    expect(other.deposited).toEqual([{ minor: 2500000, currency: 'CZK' }]);
    expect(other).not.toHaveProperty('gain');
  });

  test('is 0 in a new account', async () => {
    expect((await portfolio([])).deposited).toEqual([{ minor: 0, currency: 'EUR' }]);
  });
});

test.each([
  ['SXR8d_EQ', 'SXR8'],
  ['VUSAl_EQ', 'VUSA'],
  ['AAPL_US_EQ', 'AAPL'],
  ['BRK_B_US_EQ', 'BRK.B'],
])('%s is shown as %s', (ticker, short) => expect(shortTicker(ticker)).toBe(short));
