import type { ReturnList } from '@love/connections';
import type { AutoInvest } from '@love/core';
import { expect, test } from 'vitest';

import { toAutoInvest, toAutoInvestDraft } from './investments';
import { captionOf, filledIn, missingFrom, returnsNote, shortName, tickerOf, withReturns } from './returns';

const list: ReturnList = {
  returns: [
    { symbol: 'WRLD.DE', currency: 'EUR', yearlyReturn: 0.125, through: '2026-11', old: false },
    { symbol: 'WRLD.DE', currency: 'CZK', yearlyReturn: 0.2, through: '2026-11', old: false },
    { symbol: 'YONG.MI', currency: 'EUR', through: '2026-11', since: '2025-03', old: false },
    { symbol: 'NONE', currency: 'EUR', old: false },
    { symbol: 'LATE', currency: 'EUR', yearlyReturn: 0.07, through: '2026-10', old: true },
  ],
  requests: 1,
};
const line = (symbol: string | undefined, yearlyReturn: number, typed?: boolean) => ({ name: symbol ?? 'Mine', share: 50, yearlyReturn, ...(symbol && { symbol }), ...(typed && { typed }) });
const plan = (...split: AutoInvest['split']): AutoInvest => ({ currency: 'EUR', monthly: 200_00, day: 5, from: '2027-01', goal: 100_000_00, until: '2050-01-01', split });

test('today’s returns replace the saved ones, but never a typed one', () => {
  expect(withReturns(plan(line('WRLD.DE', 0.1), line('WRLD.DE', 0.1, true), line(undefined, 0.1), line('YONG.MI', 0.1)), list).split.map(({ yearlyReturn }) => yearlyReturn)).toEqual([0.125, 0.1, 0.1, 0.1]);
  expect(withReturns(plan(line('WRLD.DE', 0.1)), undefined)).toEqual(plan(line('WRLD.DE', 0.1)));
});

test('the form fills them in, and saves which ones were typed', () => {
  const draft = toAutoInvestDraft(plan(line('WRLD.DE', 0.1), line('LATE', 0.05, true)), { holdings: [] }, '2027-01', '2026-12-29');
  const split = filledIn(draft.split, list, 'EUR');
  expect(split.map(({ yearlyReturn, typed }) => [yearlyReturn, Boolean(typed)])).toEqual([['12.5', false], ['5', true]]);
  expect(toAutoInvest({ ...draft, split }, 'EUR', '2026-12-29').plan!.split).toEqual([line('WRLD.DE', 0.125), line('LATE', 0.05, true)]);
  expect(filledIn([{ ...split[0]!, typed: true }], list, 'EUR')[0]!.typed).toBe(false);
});

test('an older plan gets the symbols of holdings, and keeps its typed returns', () => {
  const holdings = [{ id: 'SXR8d_EQ', ticker: 'SXR8', name: 'Mine', value: 1, cost: 1, gain: 0 }];
  expect(toAutoInvestDraft(plan(line(undefined, 0.1)), { holdings }, '2027-01', '2026-12-29').split).toEqual([{ name: 'Mine', share: '50', yearlyReturn: '10', symbol: 'SXR8.DE', typed: true }]);
});

test('says where a return comes from', () => {
  const say = (symbol: string, yearlyReturn = '', typed = false, asking = false) => captionOf({ name: '', share: '', symbol, yearlyReturn, typed }, list.returns.find((one) => one.symbol === symbol), asking);
  expect(say('WRLD.DE', '12.5')).toEqual({ text: 'WRLD, calculated', missing: false });
  expect(say('WRLD.DE', '10', true)).toEqual({ text: 'WRLD, typed by you', missing: false });
  expect(say('YONG.MI')).toEqual({ text: 'YONG, prices only since March 2025. Type a return.', missing: true });
  expect(say('YONG.MI', '9', true).missing).toBe(false);
  expect(say('NONE').text).toBe('NONE, no prices for 5 years. Type a return.');
  expect(say('NEW-B', '', false, true).text).toBe('NEW.B, calculating…');
  expect(say('NEW-B')).toEqual({ text: 'NEW.B, Yahoo Finance didn’t answer. Type a return.', missing: true });
  expect(say('NEW-B', '8').text).toBe('NEW.B, calculated');
});

test('says how new the returns are', () => {
  const note = (refreshing: boolean, ...split: AutoInvest['split']) => returnsNote(plan(...split), list, refreshing, '2026-12');
  expect(note(false, line('WRLD.DE', 0.1, true), line(undefined, 0.1))).toBeUndefined();
  expect(note(false, line('WRLD.DE', 0.1))).toEqual({ text: 'Calculated from Yahoo Finance prices to the end of November 2026, in EUR and with dividends. 1 request in December.', failed: false });
  expect(note(false, line('WRLD.DE', 0.1), line('LATE', 0.1))).toEqual({ text: 'Yahoo Finance didn’t answer, so some returns only go to the end of October 2026. Press Refresh to try again.', failed: true });
  expect(note(false, line('NEW', 0.1))!.text).toContain('are the ones from when you saved them');
  expect(note(true, line('LATE', 0.1))!.failed).toBe(false);
});

test('names, and what has to be fetched', () => {
  expect(['SXR8.DE', 'BRK-B', 'AAPL'].map(tickerOf)).toEqual(['SXR8', 'BRK.B', 'AAPL']);
  expect(['iShares Core S&P 500 UCITS ETF USD (Acc)', 'Gold', 'UCITS'].map(shortName)).toEqual(['iShares Core S&P 500', 'Gold', 'UCITS']);
  expect(missingFrom(list, ['WRLD.DE', 'LATE', 'NEW'], 'EUR')).toEqual(['LATE', 'NEW']);
});
