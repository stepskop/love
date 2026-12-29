import type { Tools } from './service';

/** How much one unit of `currency` costs in Czech koruna. */
export interface Rate {
  currency: string;
  /** 24.47 */
  perUnit: number;
  /** The day it is for. The bank sets rates on working days. */
  on: string;
}

/** Where rates come from. This is the one place to change if it should be another bank. */
export interface RateSource {
  /** Its requests are counted under this name. */
  id: string;
  /** Undefined when the source doesn't have this currency. Fails when it can't be asked or read. */
  get(currency: string, send: Tools['send']): Promise<Rate | undefined>;
}

export const CZECH_NATIONAL_BANK = 'https://api.cnb.cz';

/** The daily rates of the Czech National Bank. No key is needed. */
export const czechNationalBank = (address = CZECH_NATIONAL_BANK): RateSource => ({
  id: 'cnb',
  async get(currency, send) {
    const response = await send(`${address}/cnbapi/exrates/daily?lang=EN`, { Accept: 'application/json' });
    if (!response.ok) throw new Error(`The Czech National Bank answered with ${response.status}`);
    const { rates } = (await response.json()) as { rates: { validFor: string; amount: number; currencyCode: string; rate: number }[] };
    const found = rates.find(({ currencyCode }) => currencyCode === currency);
    if (!found) return undefined;
    // Weak currencies are for 100 units.
    const perUnit = found.rate / found.amount;
    if (!(perUnit > 0) || !Number.isFinite(perUnit) || typeof found.validFor !== 'string') throw new Error('The rate of the Czech National Bank could not be read');
    return { currency, perUnit, on: found.validFor };
  },
});
