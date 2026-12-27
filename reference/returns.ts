/**
 * Growth and projection. projectedValue and monthlyNeeded are what the Investments screen shows.
 * yearlyRate is optional: growth of real purchases, from Trading 212 order history and dividends.
 */
export interface Flow { on: string /* 2026-07-02 */; amount: number /* + bought, - sold or dividend paid out */ }

const DAY = 86_400_000;
const yearsBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / DAY / 365.25;

/** Yearly rate at which your dated purchases would have grown to today's value (money-weighted, XIRR). */
export function yearlyRate(flows: Flow[], value: number, today: string): number | undefined {
  const past = flows.filter((f) => f.on < today);
  if (!past.some((f) => f.amount > 0) || value < 0) return undefined;
  const gap = (rate: number) => past.reduce((s, f) => s + f.amount * (1 + rate) ** yearsBetween(f.on, today), 0) - value;
  let lo = -0.9999, hi = 100;
  if (gap(lo) > 0 || gap(hi) < 0) return undefined;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (gap(mid) > 0) hi = mid; else lo = mid; }
  return (lo + hi) / 2;
}

/** Growth rates to compare a plan with. Data, updated once a year; never used as a promise. */
export interface GrowthReference { label: string; rate: number; source: string }

export interface InvestmentPlan {
  value: number;
  monthly: number; // from the AutoInvest plan
  payments: string[]; // future payment dates before `until`
  today: string;
  until: string; // the goal date
}
const grown = (p: InvestmentPlan, rate: number) => ({
  start: p.value * (1 + rate) ** yearsBetween(p.today, p.until),
  perUnit: p.payments.filter((d) => d < p.until).reduce((s, d) => s + (1 + rate) ** yearsBetween(d, p.until), 0),
});
export function projectedValue(p: InvestmentPlan, rate: number): number { const g = grown(p, rate); return g.start + p.monthly * g.perUnit; }
/** Monthly amount that reaches the goal. 0 when the current value alone gets there. */
export function monthlyNeeded(p: InvestmentPlan, goal: number, rate: number): number { const g = grown(p, rate); return g.perUnit ? Math.max(0, (goal - g.start) / g.perUnit) : 0; }
