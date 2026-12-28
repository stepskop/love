export interface Money {
  /** Integer in the smallest unit, such as haléře. Never a float. */
  minor: number;
  currency: string;
}

export function isMoney(value: unknown): value is Money {
  const money = value as Money | null;
  return typeof money === 'object' && money !== null && Number.isSafeInteger(money.minor) && typeof money.currency === 'string';
}

/** Reads what a person typed, such as "72 369,50". Works on the digits, so no float is involved. */
export function parseMoney(text: string, currency: string): Money | undefined {
  const match = /^([-−]?)(\d+)(?:[.,](\d{1,2}))?$/.exec(text.replace(/\s/g, ''));
  if (!match) return undefined;
  const [, sign, whole = '', part = ''] = match;
  const minor = Number(whole + part.padEnd(2, '0'));
  if (!Number.isSafeInteger(minor)) return undefined;
  return { minor: sign && minor !== 0 ? -minor : minor, currency };
}

/** The amount without its currency: "72 369", or "72 369,50" when it isn't a whole number. */
export function formatAmount({ minor }: Money): string {
  const digits = String(Math.abs(minor)).padStart(3, '0');
  const whole = digits.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  const part = digits.slice(-2);
  return (minor < 0 ? '−' : '') + whole + (part === '00' ? '' : `,${part}`);
}

/** Written before the number, without a space. Koruna and all others go after it. */
const BEFORE: Record<string, string> = { EUR: '€', USD: '$', GBP: '£' };

/** "−9 661 Kč" or "€20 503". With `sign`, money that is added gets a plus: "+€4 314". */
export function formatMoney(money: Money, { sign = false } = {}): string {
  const amount = formatAmount({ ...money, minor: Math.abs(money.minor) });
  const before = Object.prototype.hasOwnProperty.call(BEFORE, money.currency) ? BEFORE[money.currency] : undefined;
  const text = before ? before + amount : `${amount}\u00a0${money.currency === 'CZK' ? 'Kč' : money.currency}`;
  return (money.minor < 0 ? '−' : sign && money.minor > 0 ? '+' : '') + text;
}
