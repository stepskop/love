import { evaluate } from './formula';
import type { TaxSetup } from './model';
import { calculateTaxes, templates } from './taxes';

let failed = 0;
const expect = (name: string, got: unknown, want: unknown) => { const ok = got === want; if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, got, ok ? '' : `expected ${want}`); };
const error = (s: string) => { try { evaluate(s, { income: 1 }); return 'no error'; } catch (e) { return (e as Error).message; } };

// The sample plan in the design, after postponing
const income = [153500, 125000, 110000, 153500, 125000, 140000, 153500, 125000, 125000, 125000, 125000, 22000];
const total = (t: Omit<TaxSetup, 'id'>, m = income) => Math.round(calculateTaxes({ id: 'x', ...t }, 2027, m).reduce((s, e) => s + e.amount.minor, 0) / 100);

expect('Paušální daň, year', total(templates.flat), 115932);
expect('Paušální výdaje, year', total(templates.expenses), 195202);
expect('Employee, year', total(templates.employee), 363505);
expect('Employee, one month of 95 000', 95000 - total(templates.employee, [95000]), 72300);
const dpp: Omit<TaxSetup, 'id'> = { name: 'DPP', currency: 'CZK', values: [], rules: [
  { key: 'tax', name: 'Income tax', amount: { kind: 'formula', expression: 'income * 15%' }, per: 'month', collected: 'before_payout', dueDay: 15 },
  { key: 'ins', name: 'Insurance', amount: { kind: 'formula', expression: 'if(income >= 12500, income * 11.6%, 0)' }, per: 'month', collected: 'before_payout', dueDay: 15 }] };
expect('Own DPP setup, 15 000', 15000 - total(dpp, [15000]), 11010);
expect('Own DPP setup, 12 000', 12000 - total(dpp, [12000]), 10200);
expect('Order of operations', evaluate('2 + 3 * (4 - 1) / -3', {}), -1);
expect('Unknown name', error('salary * 2'), 'Unknown name: salary');
expect('Built-in names are not reachable', error('constructor'), 'Unknown name: constructor');
expect('Incomplete', error('income *'), 'The formula is incomplete');
expect('Missing bracket', error('max(1, 2'), 'Missing )');
expect('Division by zero', error('income / 0'), 'Cannot divide by zero');
if (failed) throw new Error(`${failed} checks failed`);
