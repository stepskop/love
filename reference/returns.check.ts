import { monthlyNeeded, projectedValue, yearlyRate, type Flow, type InvestmentPlan } from './returns';
let failed = 0;
const near = (n: string, got: number | undefined, want: number, tol = 1e-4) => { const ok = got !== undefined && Math.abs(got - want) < tol; if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', n, got); };
near('10% in one year', yearlyRate([{ on: '2025-01-01', amount: 100 }], 110, '2026-01-01'), 0.1, 1e-3);
near('Halved in a year', yearlyRate([{ on: '2025-01-01', amount: 100 }], 50, '2026-01-01'), -0.5, 1e-3);
near('Dividend counts as return', yearlyRate([{ on: '2024-01-01', amount: 100 }, { on: '2025-12-31', amount: -10 }], 100, '2026-01-01'), 0.0488, 1e-3);
// Independent check: build a value from a known 8% and recover it
const known: Flow[] = Array.from({ length: 36 }, (_, i) => ({ on: `${2023 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-02`, amount: 1000 }));
const grown = known.reduce((s, f) => s + f.amount * 1.08 ** ((Date.parse('2026-01-02') - Date.parse(f.on)) / 86400000 / 365.25), 0);
near('Recovers a known 8%', yearlyRate(known, grown, '2026-01-02'), 0.08, 1e-6);
const payments = Array.from({ length: 140 }, (_, i) => new Date(Date.UTC(2027, i, 20)).toISOString().slice(0, 10)).filter((d) => d < '2038-04-08');
const plan: InvestmentPlan = { value: 20000, monthly: 1000, payments, today: '2026-12-27', until: '2038-04-08' };
near('135 payments left', payments.length, 135);
near('No growth is just deposits', projectedValue(plan, 0), 155000, 0.01);
for (const rate of [0.0751, 0.1121, 0.1255]) {
  const need = monthlyNeeded(plan, 500000, rate);
  near('Paying the needed amount hits the goal', projectedValue({ ...plan, monthly: need }, rate), 500000, 0.01);
  console.log(rate, Math.round(projectedValue(plan, rate)), Math.round(need));
}
if (failed) throw new Error('failed');
