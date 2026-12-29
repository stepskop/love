import type { InstrumentReturn, ReturnList } from '@love/connections';
import type { AutoInvest, Month } from '@love/core';

import { nameOf } from '../items/items';
import type { AutoInvestDraft } from './investments';

type Line = AutoInvestDraft['split'][number];

/** SXR8.DE is SXR8 and BRK-B is BRK.B, as Trading 212 shows them. */
export const tickerOf = (symbol: string) => symbol.replace(/\.[A-Z]+$/, '').replace('-', '.');

/** As in the form: 0.125 is "12.5". */
export const returnText = (rate: number) => String(Math.round(rate * 10_000) / 100).replace('-', '−');

/** "iShares Core S&P 500 UCITS ETF USD (Acc)" is too long for a list. */
export const shortName = (name: string) => name.replace(/\s+UCITS\b.*$/i, '') || name;

export const returnOf = (list: ReturnList | undefined, symbol: string | undefined, currency: string): InstrumentReturn | undefined =>
  symbol === undefined ? undefined : list?.returns.find((one) => one.symbol === symbol && one.currency === currency);

/** The plan with today's returns, except where someone typed their own. */
export function withReturns(plan: AutoInvest, list: ReturnList | undefined): AutoInvest {
  return {
    ...plan,
    split: plan.split.map((line) => {
      const yearlyReturn = line.typed ? undefined : returnOf(list, line.symbol, plan.currency)?.yearlyReturn;
      return yearlyReturn === undefined ? line : { ...line, yearlyReturn };
    }),
  };
}

/** What a refresh has to get. */
export const calculatedIn = ({ split }: Pick<AutoInvest, 'split'>): string[] => split.flatMap(({ symbol, typed }) => (symbol !== undefined && !typed ? [symbol] : []));

export const missingFrom = (list: ReturnList | undefined, symbols: string[], currency: string) => symbols.filter((symbol) => returnOf(list, symbol, currency)?.old !== false);

/** The form with the calculated returns filled in. One that was typed the same counts as calculated. */
export function filledIn(split: Line[], list: ReturnList | undefined, currency: string): Line[] {
  return split.map((line) => {
    const found = returnOf(list, line.symbol, currency)?.yearlyReturn;
    if (found === undefined) return line;
    const text = returnText(found);
    return !line.typed || line.yearlyReturn === text ? { ...line, yearlyReturn: text, typed: false } : line;
  });
}

/** What is under the name of an instrument in the form. */
export function captionOf({ symbol, typed, yearlyReturn }: Line, found: InstrumentReturn | undefined, asking: boolean): { text: string; missing: boolean } {
  const ticker = tickerOf(symbol!);
  const say = (text: string, missing = false) => ({ text: `${ticker}, ${text}`, missing });
  if (typed && yearlyReturn.trim() !== '') return say('typed by you');
  if (found?.yearlyReturn !== undefined) return say(typed ? 'typed by you' : 'calculated');
  if (asking) return say('calculating…');
  if (found?.since !== undefined) return say(`prices only since ${monthOf(found.since)}. Type a return.`, true);
  if (found) return say('no prices for 5 years. Type a return.', true);
  // The one from when it was saved.
  if (yearlyReturn.trim() !== '') return say('calculated');
  return say('Yahoo Finance didn’t answer. Type a return.', true);
}

/** Under the split. Undefined when all returns were typed. */
export function returnsNote(plan: AutoInvest, list: ReturnList | undefined, refreshing: boolean, now: Month): { text: string; failed: boolean } | undefined {
  const symbols = calculatedIn(plan);
  if (symbols.length === 0) return undefined;
  const months = symbols.flatMap((symbol) => returnOf(list, symbol, plan.currency)?.through ?? []).sort();
  if (missingFrom(list, symbols, plan.currency).length > 0) {
    if (refreshing) return { text: 'Getting prices from Yahoo Finance…', failed: false };
    const from = months[0] === undefined ? 'are the ones from when you saved them' : `only go to the end of ${monthOf(months[0])}`;
    return { text: `Yahoo Finance didn’t answer, so some returns ${from}. Press Refresh to try again.`, failed: true };
  }
  const requests = list?.requests ?? 0;
  const until = months.length > 0 ? ` to the end of ${monthOf(months.at(-1)!)}` : '';
  return { text: `Calculated from Yahoo Finance prices${until}, in ${plan.currency} and with dividends. ${requests} ${requests === 1 ? 'request' : 'requests'} in ${nameOf(now)}.`, failed: false };
}

/** "March 2025" */
const monthOf = (month: Month) => `${nameOf(month)} ${month.slice(0, 4)}`;
