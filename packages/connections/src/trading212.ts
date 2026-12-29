// The public API of Trading 212, version 0, which is still a beta. It is described at
// https://docs.trading212.com/api. Only reads, so a key without any right to place orders is enough.
import { toMinor, type Money } from '@love/core';

import type { Rate } from './rates';
import { ServiceError, type Keys, type Service, type Tools } from './service';

export const TRADING_212 = 'https://live.trading212.com';

/** The main currency of the app. It needs no rate. */
const MAIN = 'CZK';
const PAGE = 50;
/** The limit starts again after a minute at most. */
const LONGEST_WAIT_MS = 61_000;
/** Ends the search if the next page never stops coming. 15 000 entries. */
const MOST_PAGES = 300;

/** All amounts are in the currency of the account, in its smallest unit, except what `deposited` says. */
export interface Portfolio {
  currency: string;
  /** Everything together, with the free cash. */
  value: number;
  cash: number;
  /** Without what was paid out. One for each currency that was paid in. */
  deposited: Money[];
  dividends: number;
  /** `value` without what was deposited. Missing when that was in another currency. */
  gain?: number;
  /** To show it in the main currency. Missing when there was never one, and for an account in Czech koruna. */
  rate?: Rate;
  /** The largest first. */
  holdings: Holding[];
}

export interface Holding {
  /** The one of Trading 212, such as SXR8d_EQ. */
  id: string;
  /** SXR8 */
  ticker: string;
  name: string;
  value: number;
  /** What was paid for it. */
  cost: number;
  gain: number;
}

/** An entry of the history. It never changes, so it is fetched once. */
interface Entry extends Money {
  id: string;
}

interface Saved {
  currency: string;
  value: number;
  cash: number;
  holdings: Holding[];
  /** What was paid in, and paid out with a minus. */
  deposits: Entry[];
  dividends: Entry[];
  rate?: Rate;
}

export const trading212 = (address: string): Service<Saved, Portfolio> => ({
  name: 'Trading 212',
  keys: ['key', 'secret'],
  // The slowest limit: one account summary in 5 seconds.
  refreshEveryMs: 5_000,

  async refresh(keys, before, tools) {
    const get = (path: string, query?: URLSearchParams) => fetchJson(`${address}/api/v0/equity/${path}${query ? `?${query}` : ''}`, keys, tools);
    const summary = object((await get('account/summary')).body);
    const currency = text(summary.currency);
    const { availableToTrade, reservedForOrders, inPies } = object(summary.cash);
    const holdings = list((await get('positions')).body).map((one) => toHolding(object(one), currency));
    // Dividends are in the currency of the account, so with another one all of them are fetched again.
    const known = before?.currency === currency ? before : undefined;
    const saved = {
      currency,
      value: amount(summary.totalValue),
      cash: amount(availableToTrade) + amount(reservedForOrders ?? 0) + amount(inPies ?? 0),
      holdings,
      deposits: await fetchHistory(get, tools, 'history/transactions', known?.deposits, toDeposit),
      dividends: await fetchHistory(get, tools, 'history/dividends', known?.dividends, (entry) => ({ minor: amount(entry.amount), currency })),
    };
    const rate = currency === MAIN ? undefined : ((await tools.rate(currency)) ?? known?.rate);
    return { ...saved, ...(rate && { rate }) };
  },

  show({ currency, value, cash, holdings, deposits, dividends, rate }) {
    const byCurrency = new Map<string, number>([[currency, 0]]);
    for (const entry of deposits) byCurrency.set(entry.currency, (byCurrency.get(entry.currency) ?? 0) + entry.minor);
    const deposited = [...byCurrency].map(([name, minor]) => ({ minor, currency: name })).filter(({ minor }, _, all) => minor !== 0 || all.length === 1);
    const [only, ...others] = deposited;
    return {
      currency,
      value,
      cash,
      deposited,
      dividends: dividends.reduce((sum, { minor }) => sum + minor, 0),
      ...(others.length === 0 && only?.currency === currency && { gain: value - only.minor }),
      ...(rate && { rate }),
      holdings: [...holdings].sort((a, b) => b.value - a.value),
    };
  },
});

type Get = (path: string, query?: URLSearchParams) => Promise<Page>;
interface Page {
  body: unknown;
  /** Before this, the same address refuses another request. */
  waitUntil?: number;
}

/** Adds what is new to what is known. The newest are first, so it can stop at a page with a known entry. */
async function fetchHistory(get: Get, { now, wait }: Tools, path: string, known: Entry[] = [], read: (entry: Record<string, unknown>) => Money | undefined): Promise<Entry[]> {
  const before = new Set(known.map(({ id }) => id));
  const entries = new Map(known.map((entry) => [entry.id, entry]));
  let query = new URLSearchParams({ limit: String(PAGE) });
  for (let page = 0; page < MOST_PAGES; page++) {
    const { body, waitUntil } = await get(path, query);
    const { items, nextPagePath } = object(body);
    let met = false;
    for (const item of list(items).map(object)) {
      const id = text(item.reference);
      met ||= before.has(id);
      // The ones that aren't counted are kept too, as 0, so that the next refresh stops at them.
      entries.set(id, { id, ...(read(item) ?? { minor: 0, currency: text(item.currency) }) });
    }
    if (met || typeof nextPagePath !== 'string') return [...entries.values()];
    // Sometimes only the part after the "?". Nothing else of it is used, so the key never goes to another address.
    query = new URLSearchParams(nextPagePath.slice(nextPagePath.indexOf('?') + 1));
    if (!query.has('cursor')) return [...entries.values()];
    if (waitUntil !== undefined && waitUntil > now()) await wait(Math.min(waitUntil - now(), LONGEST_WAIT_MS));
  }
  throw new ServiceError('Trading 212 has a longer history than Love can read.');
}

function toDeposit({ type, amount: value, currency }: Record<string, unknown>): Money | undefined {
  const minor = amount(value);
  if (type === 'DEPOSIT') return { minor, currency: text(currency) };
  if (type === 'WITHDRAW') return { minor: -Math.abs(minor), currency: text(currency) };
  // To or from another account at Trading 212, with its own sign.
  if (type === 'TRANSFER') return { minor, currency: text(currency) };
  return undefined; // Such as a fee, which isn't money that was paid in.
}

function toHolding({ instrument, walletImpact }: Record<string, unknown>, account: string): Holding {
  const { ticker, name } = object(instrument);
  const { currency, currentValue, totalCost } = object(walletImpact);
  if (currency !== account) throw unreadable();
  const [value, cost] = [amount(currentValue), amount(totalCost)];
  return { id: text(ticker), ticker: shortTicker(text(ticker)), name: text(name), value, cost, gain: value - cost };
}

/** "SXR8d_EQ" is SXR8 and "BRK_B_US_EQ" is BRK.B. The rest says where it is traded. */
export const shortTicker = (ticker: string) =>
  ticker
    .replace(/_EQ$/, '')
    .replace(/_[A-Z]{2}$|[a-z]+$/, '')
    .replaceAll('_', '.');

async function fetchJson(url: string, { key, secret }: Keys, { send, now }: Tools): Promise<Page> {
  const response = await send(url, { Authorization: `Basic ${btoa(`${key}:${secret}`)}`, Accept: 'application/json' });
  const seconds = Number(response.headers.get('x-ratelimit-reset'));
  const waitUntil = seconds > 0 ? seconds * 1000 : undefined;
  if (!response.ok) throw new ServiceError(problemOf(response.status, waitUntil === undefined ? undefined : waitUntil - now()));
  const body: unknown = await response.json().catch(() => {
    throw unreadable();
  });
  return { body, ...(response.headers.get('x-ratelimit-remaining') === '0' && waitUntil !== undefined && { waitUntil }) };
}

function problemOf(status: number, waitMs = 0): string {
  switch (status) {
    case 401:
      return 'Trading 212 doesn’t accept this key. Create a new one in your real account, not the practice one.';
    case 403:
      return 'This key isn’t allowed to read enough. Create one that can read account data, history and your portfolio.';
    case 429:
      return `Trading 212 allows only a few requests. Try again in ${waitMs > 1_000 ? `${Math.ceil(waitMs / 1000)} seconds` : 'a minute'}.`;
    default:
      return status >= 500 || status === 408 ? 'Trading 212 doesn’t work now. Try again later.' : `Trading 212 refused the request (${status}). Love may need an update.`;
  }
}

const unreadable = () => new ServiceError('Trading 212 answered in a way that Love doesn’t understand. Love may need an update.');

// The beta can change without notice. A missing number must never count as 0.
function object(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw unreadable();
  return value as Record<string, unknown>;
}
function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw unreadable();
  return value;
}
function text(value: unknown): string {
  if (typeof value !== 'string' || value === '') throw unreadable();
  return value;
}
/** They come as decimals, and from here on they are in the smallest unit. */
function amount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw unreadable();
  return toMinor(value);
}
