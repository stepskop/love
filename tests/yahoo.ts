import { addMonths } from '@love/core';

const HOUR = 3600;
/** Yearly growth of made-up instruments. The euro doesn't change against the dollar and the koruna. */
const GROWTH: Record<string, { rate: number; name?: string; first?: string; currency?: string }> = {
  'WRLD.DE': { rate: 0.1, name: 'World Shares UCITS ETF EUR (Acc)' },
  'EURP.DE': { rate: 0.06, name: 'Europe Shares UCITS ETF' },
  'GOLD.DE': { rate: 0.03, name: 'Gold' },
  'TECH.DE': { rate: 0.15, name: 'Tech Shares UCITS ETF EUR (Acc)' },
  'YONG.MI': { rate: 0.2, name: 'Young Tech UCITS ETF', first: 'young' },
  'EURUSD=X': { rate: 0, currency: 'USD' },
  'EURCZK=X': { rate: 0, currency: 'CZK' },
};

/** Answers like Yahoo Finance: prices that grow by the same part every year. */
export function answerLikeYahoo(url: URL): [number, unknown] {
  const now = new Date().toISOString().slice(0, 7);
  if (url.pathname === '/v1/finance/search') {
    const words = url.searchParams.get('q')!.toLowerCase();
    const found = Object.entries(GROWTH).filter(([symbol, { name }]) => name && `${symbol} ${name}`.toLowerCase().includes(words));
    return [200, { count: found.length, quotes: found.map(([symbol, { name }]) => ({ symbol, longname: name, quoteType: 'ETF', exchDisp: symbol.endsWith('.MI') ? 'Milan' : 'XETRA' })) }];
  }
  const instrument = GROWTH[decodeURIComponent(url.pathname.split('/').at(-1)!)];
  if (!instrument) return [404, { chart: { result: null, error: { code: 'Not Found' } } }];
  const first = instrument.first ? addMonths(now, -20) : addMonths(now, -70);
  const months = Array.from({ length: 71 }, (_, i) => addMonths(now, i - 70)).filter((month) => month >= first);
  return [200, {
    chart: {
      result: [{
        meta: { currency: instrument.currency ?? 'EUR', gmtoffset: HOUR, firstTradeDate: Date.parse(`${first}-10`) / 1000 },
        timestamp: months.map((month) => Date.parse(`${month}-01`) / 1000 - HOUR),
        indicators: { adjclose: [{ adjclose: months.map((_, i) => 100 * (1 + instrument.rate) ** (i / 12)) }] },
      }],
      error: null,
    },
  }];
}
