import { expect, test } from 'vitest';

import { czechNationalBank } from './rates';

const answer = (body: unknown, status = 200) => async () => new Response(JSON.stringify(body), { status });
const euro = { validFor: '2027-01-04', order: 1, country: 'EMU', currency: 'euro', amount: 1, currencyCode: 'EUR', rate: 24.47 };
const { get } = czechNationalBank();

test('the price of one unit, also when the bank gives it for 100', async () => {
  const send = answer({ rates: [euro, { ...euro, amount: 100, currencyCode: 'JPY', rate: 13.5 }] });
  expect(await get('EUR', send)).toEqual({ currency: 'EUR', perUnit: 24.47, on: '2027-01-04' });
  expect((await get('JPY', send))?.perUnit).toBeCloseTo(0.135);
  expect(await get('XXX', send)).toBeUndefined();
});

test('never a wrong rate', async () => {
  for (const send of [answer({}, 500), answer({}), answer({ rates: [{ ...euro, rate: '24,47' }] }), answer({ rates: [{ ...euro, rate: 0 }] }), answer({ rates: [{ ...euro, amount: undefined }] })]) {
    await expect(get('EUR', send)).rejects.toThrow();
  }
});
