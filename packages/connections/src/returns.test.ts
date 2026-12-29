import { addMonths } from '@love/core';
import { expect, test } from 'vitest';

import { Returns, symbolOf, type SavedReturn } from './index';

/** The time of a month's price: its first midnight at the exchange. */
const HOUR = 3600;
const midnight = (month: string, offset: number) => Date.parse(`${month}-01`) / 1000 - offset;

interface Instrument {
  currency: string;
  /** Hours before UTC in winter. Berlin is 1. */
  offset?: number;
  first?: string;
  price(month: string): number | null;
}

/** Years since the end of November 2021. */
const years = (month: string) => (Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - (2021 * 12 + 11)) / 12;
const growing = (rate: number, currency: string, more: Partial<Instrument> = {}): Instrument => ({ currency, price: (month) => 100 * (1 + rate) ** years(month), ...more });

function setUp(instruments: Record<string, Instrument>) {
  const asked: string[] = [];
  const state = { now: Date.UTC(2026, 11, 28, 17), broken: undefined as number | undefined, saved: [] as SavedReturn[], count: 0 };
  const send = async (address: string): Promise<Response> => {
    const url = new URL(address);
    const symbol = decodeURIComponent(url.pathname.split('/').at(-1)!);
    asked.push(symbol);
    if (state.broken) return Response.json({}, { status: state.broken });
    const found = instruments[symbol];
    if (!found) return Response.json({ chart: { result: null, error: { code: 'Not Found', description: 'No data found, symbol may be delisted' } } }, { status: 404 });
    const offset = (found.offset ?? 0) * HOUR;
    const now = new Date(state.now).toISOString().slice(0, 7);
    const months: string[] = [];
    for (let month = found.first ?? '2021-01'; month <= now; month = addMonths(month, 1)) if (midnight(month, offset) >= Number(url.searchParams.get('period1'))) months.push(month);
    // In summer the exchange is an hour further. The current month comes twice, the second time with the time of the last price.
    const timestamp = [...months.map((month) => midnight(month, offset) - (found.offset && /-0[4-9]|-10/.test(month) ? HOUR : 0)), state.now / 1000];
    return Response.json({
      chart: {
        result: [{
          meta: { currency: found.currency, gmtoffset: offset, firstTradeDate: midnight(found.first ?? '2010-01', offset) + 10 * 24 * HOUR },
          timestamp,
          indicators: { adjclose: [{ adjclose: [...months.map(found.price), 9999] }] },
        }],
        error: null,
      },
    });
  };
  const returns = new Returns(
    {
      read: async () => state.saved,
      write: async (saved) => void (state.saved = saved),
      count: async (service) => void (state.count += service === 'yahoo' ? 1 : 0),
      counted: async () => state.count,
    },
    { send, now: () => state.now },
  );
  const get = async (currency: string, ...symbols: string[]) => {
    await returns.update(currency, symbols);
    return (await returns.list()).returns;
  };
  return { returns, state, asked, get };
}

test('5 whole years, without the month that isn’t over', async () => {
  const { get } = setUp({ 'SXR8.DE': growing(0.125, 'EUR', { offset: 1 }), 'BRK-B': growing(0.08, 'EUR', { offset: -5 }) });
  expect(await get('EUR', 'SXR8.DE', 'BRK-B')).toEqual([
    { symbol: 'BRK-B', currency: 'EUR', yearlyReturn: 0.08, through: '2026-11', old: false },
    { symbol: 'SXR8.DE', currency: 'EUR', yearlyReturn: 0.125, through: '2026-11', old: false },
  ]);
});

test('in the currency of the account', async () => {
  const { get, asked } = setUp({
    'BRK-B': growing(0.1, 'USD', { offset: -5 }),
    'ISF.L': growing(0.05, 'GBp'),
    'EURUSD=X': growing(-0.02, 'USD'),
    'EURGBP=X': growing(0, 'GBP'),
    'USDCZK=X': growing(0.03, 'CZK'),
  });
  // The euro lost 2% a year against the dollar, so dollars earned more.
  expect(await get('EUR', 'BRK-B')).toMatchObject([{ yearlyReturn: 0.122 }]);
  expect(await get('EUR', 'ISF.L')).toMatchObject([{ symbol: 'ISF.L', yearlyReturn: 0.05 }, {}]);
  expect(await get('CZK', 'BRK-B')).toMatchObject([{ currency: 'CZK', yearlyReturn: 0.133 }, {}]);
  expect(asked).toEqual(['BRK-B', 'EURUSD=X', 'ISF.L', 'EURGBP=X', 'BRK-B', 'USDCZK=X']);
});

test('younger than 5 years, unknown, and not traded any more', async () => {
  const { get } = setUp({
    'WDEF.MI': growing(0.2, 'EUR', { first: '2025-03', offset: 1 }),
    'OLD.DE': { ...growing(0.2, 'EUR'), price: (month) => (month > '2026-05' ? null : 5) },
    'QUIET.DE': { ...growing(0.2, 'EUR'), price: (month) => (month > '2026-10' ? null : 5) },
  });
  expect(await get('EUR', 'WDEF.MI', 'NOPE.DE', 'OLD.DE', 'QUIET.DE')).toEqual([
    { symbol: 'QUIET.DE', currency: 'EUR', yearlyReturn: 0, through: '2026-10', old: false },
    { symbol: 'OLD.DE', currency: 'EUR', old: false },
    { symbol: 'NOPE.DE', currency: 'EUR', old: false },
    { symbol: 'WDEF.MI', currency: 'EUR', through: '2026-11', since: '2025-03', old: false },
  ]);
});

test('asks once a month, and keeps the last return when it fails', async () => {
  const { get, state, asked, returns } = setUp({ 'SXR8.DE': growing(0.125, 'EUR', { offset: 1 }) });
  await get('EUR', 'SXR8.DE', 'SXR8.DE');
  await get('EUR', 'SXR8.DE');
  expect(asked).toHaveLength(1);
  state.now = Date.UTC(2027, 0, 1, 1);
  expect((await returns.list()).returns).toMatchObject([{ old: true }]);
  state.broken = 503;
  expect(await get('EUR', 'SXR8.DE')).toMatchObject([{ yearlyReturn: 0.125, through: '2026-11', old: true }]);
  state.broken = undefined;
  expect(await get('EUR', 'SXR8.DE')).toMatchObject([{ through: '2026-12', old: false }]);
  expect(await returns.list()).toMatchObject({ requests: 3 });
});

test('search shows only what can be bought', async () => {
  const quotes = [
    { symbol: 'VWCE.DE', quoteType: 'ETF', longname: 'Vanguard FTSE  All-World ', shortname: 'Vanguard', exchDisp: 'XETRA' },
    { symbol: '^990100-USD-STRD', quoteType: 'INDEX', shortname: 'MSCI WORLD', exchDisp: 'MSC' },
    { symbol: 'SXR8.MU', quoteType: 'ETF', shortname: 'iShares', exchange: 'MUN' },
  ];
  const send = async (url: string) => (url.includes('q=down') ? Response.json({}, { status: 500 }) : Response.json({ quotes: url.includes('q=a+%26+b') ? quotes : [] }));
  const returns = new Returns({ read: async () => [], write: async () => {}, count: async () => {}, counted: async () => 0 }, { send, now: () => 0 });
  expect(await returns.search(' a & b ')).toEqual([{ symbol: 'VWCE.DE', name: 'Vanguard FTSE All-World', exchange: 'XETRA' }, { symbol: 'SXR8.MU', name: 'iShares', exchange: 'MUN' }]);
  expect([await returns.search('zzz'), await returns.search(' ')]).toEqual([[], []]);
  await expect(returns.search('down')).rejects.toThrow('Yahoo Finance didn’t answer');
});

test('refuses what isn’t an instrument', () => {
  const { returns } = setUp({});
  expect(() => returns.update('EUR', ['../../x'])).toThrow();
  expect(() => returns.update('EUR', 'SXR8.DE')).toThrow();
  expect(() => returns.update('euro', ['SXR8.DE'])).toThrow();
});

test('finds the symbol of a holding', () => {
  expect(['SXR8d_EQ', 'VUSAl_EQ', 'BRK_B_US_EQ', 'AAPL_US_EQ', 'WDEFm_EQ', 'XYZq_EQ', 'other'].map(symbolOf)).toEqual(['SXR8.DE', 'VUSA.L', 'BRK-B', 'AAPL', 'WDEF.MI', undefined, undefined]);
});
