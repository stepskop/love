// Prices from Yahoo Finance, for the average return of an instrument over the last 5 years. The
// addresses are the ones of its own website. They are not official, so they can change without notice.
import { addMonths, type Month } from '@love/core';

import { ServiceError, type Tools } from './service';

export const YAHOO = 'https://query1.finance.yahoo.com';
/** Its requests are counted under this name. */
const ID = 'yahoo';
const YEARS = 5;
const MOST_FOUND = 8;
const LONGEST_SEARCH = 100;
/** For one person. */
const MOST_SYMBOLS = 50;
/** An instrument without a price for longer isn't traded any more. */
const OLDEST_END = 3;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** What Yahoo Finance found. */
export interface FoundInstrument {
  /** The one of Yahoo Finance, such as SXR8.DE. */
  symbol: string;
  name: string;
  exchange: string;
}

/** Without `yearlyReturn` it can't be calculated, because there are no prices, or not for long enough. */
interface Calculated {
  symbol: string;
  /** What the return is in. */
  currency: string;
  /** 0.125 is 12.5% a year, with dividends, for the 5 years until the end of `through`. */
  yearlyReturn?: number;
  through?: Month;
  /** The month of the first price, when that is less than 5 years ago. */
  since?: Month;
}

export interface SavedReturn extends Calculated {
  /** The last whole month when it was asked for. */
  asked: Month;
}

export interface InstrumentReturn extends Calculated {
  /** There should be a newer one, but Yahoo Finance wasn't asked yet or didn't answer. */
  old: boolean;
}

export interface ReturnList {
  returns: InstrumentReturn[];
  /** All to Yahoo Finance in this month, also the failed ones. */
  requests: number;
}

/** Where the returns of one person are kept. They can be calculated again. */
export interface ReturnShelf {
  read(): Promise<SavedReturn[]>;
  write(returns: SavedReturn[]): Promise<void>;
  count(service: string, month: Month): Promise<void>;
  counted(service: string, month: Month): Promise<number>;
}

/**
 * The returns of one person's instruments. Only whole months count, so each instrument is asked for
 * once a month, and stays the same in between. Nothing here runs by itself.
 */
export class Returns {
  #last: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly shelf: ReturnShelf,
    /** Its `send` doesn't count. */
    private readonly outside: Pick<Tools, 'send' | 'now'>,
    private readonly address = YAHOO,
  ) {}

  /** Asks nobody. */
  async list(): Promise<ReturnList> {
    const last = this.#lastMonth();
    const saved = await this.shelf.read();
    return { returns: saved.map(({ asked, ...one }) => ({ ...one, old: asked < last })), requests: await this.shelf.counted(ID, this.#month()) };
  }

  /** Gets the ones that are missing or old. What fails stays as it was, and `old` says so. */
  update(currency: unknown, symbols: unknown): Promise<void> {
    if (!isCurrency(currency) || !Array.isArray(symbols) || symbols.length > MOST_SYMBOLS || !symbols.every(isSymbol)) throw new ServiceError('These instruments can’t be read. Update Love.');
    const work = this.#last.then(() => this.#update(currency, [...new Set(symbols)]));
    this.#last = work.catch(() => undefined);
    return work;
  }

  async #update(currency: string, symbols: string[]): Promise<void> {
    const asked = this.#lastMonth();
    const rates = new Map<string, Promise<Prices | undefined>>();
    const rate = (pair: string) => {
      if (!rates.has(pair)) rates.set(pair, this.#prices(pair));
      return rates.get(pair)!;
    };
    for (const symbol of symbols) {
      const before = await this.shelf.read();
      if (before.some((one) => one.symbol === symbol && one.currency === currency && one.asked === asked)) continue;
      let found: SavedReturn;
      try {
        found = { ...(await this.#calculate(symbol, currency, rate)), asked };
      } catch {
        continue;
      }
      await this.shelf.write([found, ...before.filter((one) => one.symbol !== symbol)].slice(0, MOST_SYMBOLS));
    }
  }

  async search(text: unknown): Promise<FoundInstrument[]> {
    const words = typeof text === 'string' ? text.trim().slice(0, LONGEST_SEARCH) : '';
    if (!words) return [];
    try {
      const response = await this.#send(`/v1/finance/search?${new URLSearchParams({ q: words, quotesCount: '20', newsCount: '0' })}`);
      if (!response.ok) throw new Error(`Yahoo Finance answered with ${response.status}`);
      const { quotes } = (await response.json()) as { quotes: Record<string, unknown>[] };
      return quotes
        .filter(({ symbol, quoteType }) => isSymbol(symbol) && ['ETF', 'EQUITY', 'MUTUALFUND'].includes(String(quoteType)))
        .map(({ symbol, longname, shortname, exchDisp, exchange }) => ({ symbol: String(symbol), name: String(longname || shortname || symbol).replace(/\s+/g, ' ').trim(), exchange: String(exchDisp || exchange || '') }))
        .slice(0, MOST_FOUND);
    } catch (error) {
      throw new ServiceError('Yahoo Finance didn’t answer. Try again later, or type the instrument in yourself.', { cause: error });
    }
  }

  async #calculate(symbol: string, currency: string, rate: (pair: string) => Promise<Prices | undefined>): Promise<Calculated> {
    const prices = await this.#prices(symbol);
    const last = this.#lastMonth();
    const through = prices && [...prices.byMonth.keys()].filter((month) => month <= last).sort().at(-1);
    if (!prices || !through || through < addMonths(last, -OLDEST_END)) return { symbol, currency };
    const start = addMonths(through, -12 * YEARS);
    const [first, end] = [prices.byMonth.get(start), prices.byMonth.get(through)!];
    if (first === undefined) return { symbol, currency, through, ...(prices.since > start && { since: prices.since }) };
    const own = wholeUnit(prices.currency);
    let growth = end / first;
    if (own !== currency) {
      const [base, other] = pairOf(own, currency);
      const rates = await rate(`${base}${other}=X`);
      const [before, after] = [rates?.byMonth.get(start), rates?.byMonth.get(through)];
      if (!before || !after) throw new Error(`Yahoo Finance has no rate for ${base} and ${other}`);
      growth *= base === own ? after / before : before / after;
    }
    // One decimal of a percent, because more would only look exact.
    return { symbol, currency, through, yearlyReturn: Math.round((growth ** (1 / YEARS) - 1) * 1000) / 1000 };
  }

  /** The last price of each month, with dividends counted in. Undefined when there is no such instrument. */
  async #prices(symbol: string): Promise<Prices | undefined> {
    const now = this.outside.now();
    // Older than needed, because the last whole month of the instrument can be a bit older too.
    const from = Date.parse(`${addMonths(this.#lastMonth(), -12 * YEARS - OLDEST_END)}-01`) - DAY;
    const query = new URLSearchParams({ interval: '1mo', period1: String(from / 1000), period2: String(Math.floor(now / 1000)) });
    const response = await this.#send(`/v8/finance/chart/${encodeURIComponent(symbol)}?${query}`);
    if (response.status === 404) return undefined;
    if (!response.ok) throw new Error(`Yahoo Finance answered with ${response.status}`);
    const { meta, timestamp = [], indicators } = ((await response.json()) as Chart).chart.result[0]!;
    const adjusted = indicators.adjclose?.[0]?.adjclose ?? [];
    const byMonth = new Map<Month, number>();
    timestamp.forEach((seconds, i) => {
      const price = adjusted[i];
      if (typeof price !== 'number' || !(price > 0)) return;
      // A month's price has the time of the month's first midnight at the exchange. That can be an hour off, because
      // the offset is today's, also for months with another daylight saving time. The price of today comes last.
      byMonth.set(monthOf((seconds + meta.gmtoffset) * 1000 + 2 * HOUR), price);
    });
    if (!isCurrency(meta.currency)) throw new Error('Yahoo Finance didn’t say the currency');
    return { currency: meta.currency, since: monthOf((meta.firstTradeDate ?? timestamp[0] ?? now / 1000) * 1000), byMonth };
  }

  async #send(path: string): Promise<Response> {
    // Counted first, so that one without an answer counts too.
    await this.shelf.count(ID, this.#month());
    return this.outside.send(`${this.address}${path}`, { Accept: 'application/json' });
  }

  /** In UTC, so that it is the same on every device. */
  #month = () => monthOf(this.outside.now());
  /** The last one that is over. */
  #lastMonth = () => addMonths(this.#month(), -1);
}

interface Prices {
  currency: string;
  since: Month;
  byMonth: Map<Month, number>;
}

/** Only what is used here. */
interface Chart {
  chart: {
    result: {
      meta: { currency: string; gmtoffset: number; firstTradeDate?: number | null };
      timestamp?: number[];
      indicators: { adjclose?: { adjclose?: (number | null)[] }[] };
    }[];
  };
}

const monthOf = (time: number): Month => new Date(time).toISOString().slice(0, 7);
const isCurrency = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z]{3}$/.test(value);
const isSymbol = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9.&-]{1,30}$/.test(value);

/** Some prices are in pence and other hundredths. A return is the same in both. */
const wholeUnit = (currency: string) => ({ GBp: 'GBP', GBX: 'GBP', ZAc: 'ZAR', ILA: 'ILS' })[currency] ?? currency;

/** Rates are written with the stronger one first, such as EURUSD and USDCZK. */
const FIRST = ['EUR', 'GBP', 'USD'];
const rank = (currency: string) => (FIRST.includes(currency) ? FIRST.indexOf(currency) : FIRST.length);
const pairOf = (a: string, b: string): [base: string, other: string] => (rank(b) < rank(a) ? [b, a] : [a, b]);

/** Exchanges as Trading 212 and Yahoo Finance write them. */
const EXCHANGES: Record<string, string> = { d: '.DE', l: '.L', m: '.MI', a: '.AS', p: '.PA', s: '.SW', e: '.MC' };

/** From the ticker of Trading 212: SXR8d_EQ is SXR8.DE and BRK_B_US_EQ is BRK-B. Undefined for an exchange that isn't known here. */
export function symbolOf(ticker: string): string | undefined {
  const american = /^([A-Z0-9_]+)_US_EQ$/.exec(ticker);
  if (american) return american[1]!.replaceAll('_', '-');
  const [, name, exchange] = /^([A-Z0-9]+)([a-z])_EQ$/.exec(ticker) ?? [];
  return name && EXCHANGES[exchange!] && name + EXCHANGES[exchange!];
}
