/**
 * The formula language for income, taxes and spending. No eval.
 *   numbers and percents   1200, 15%
 *   operators              + - * /  >= <= > <  ( )
 *   functions              min(a, b, ...)  max(a, b, ...)  round(x)  if(test, then, else)
 *   names                  whatever the caller provides, e.g. income
 */
export class FormulaError extends Error {}

export function evaluate(source: string, names: Record<string, number>): number {
  const t = source.match(/\d+(?:\.\d+)?|[a-z_]\w*|>=|<=|\S/gi) ?? [];
  let i = 0;
  const take = (x: string) => { if (t[i] !== x) throw new FormulaError(t[i] === undefined ? `Missing ${x}` : `Expected ${x} before ${t[i]}`); i++; };

  const atom = (): number => {
    const x = t[i++];
    if (x === undefined) throw new FormulaError('The formula is incomplete');
    if (x === '-') return -atom();
    let v: number;
    if (x === '(') { v = compare(); take(')'); }
    else if (/^\d/.test(x)) v = Number(x);
    else if (/^[a-z_]/i.test(x)) v = t[i] === '(' ? call(x) : lookup(x);
    else throw new FormulaError(`Unexpected ${x}`);
    while (t[i] === '%') { i++; v /= 100; }
    return v;
  };
  const lookup = (x: string): number => {
    const v = Object.prototype.hasOwnProperty.call(names, x) ? names[x] : undefined;
    if (v === undefined) throw new FormulaError(`Unknown name: ${x}`);
    return v;
  };
  const call = (fn: string): number => {
    take('(');
    const a = [compare()];
    while (t[i] === ',') { i++; a.push(compare()); }
    take(')');
    const [p = 0, q = 0, r = 0] = a;
    if (fn === 'min') return Math.min(...a);
    if (fn === 'max') return Math.max(...a);
    if (fn === 'round' && a.length === 1) return Math.round(p);
    if (fn === 'if' && a.length === 3) return p ? q : r;
    throw new FormulaError(`Check the function ${fn}`);
  };
  const product = (): number => { let v = atom(); while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * atom() : v / atom(); return v; };
  const total = (): number => { let v = product(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + product() : v - product(); return v; };
  const compare = (): number => {
    const a = total(), op = t[i];
    if (op !== '>=' && op !== '<=' && op !== '>' && op !== '<') return a;
    i++;
    const b = total();
    return Number(op === '>=' ? a >= b : op === '<=' ? a <= b : op === '>' ? a > b : a < b);
  };

  const v = compare();
  if (i < t.length) throw new FormulaError(`Unexpected ${t[i]}`);
  if (!Number.isFinite(v)) throw new FormulaError('Cannot divide by zero');
  return v;
}
