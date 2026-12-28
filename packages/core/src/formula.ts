/**
 * The formula language for income, taxes and spending. It has no eval.
 *
 *   numbers and percents   1200, 15%
 *   operators              + - * /  >= <= > <  ( )
 *   functions              min(a, b, ...)  max(a, b, ...)  round(x)  if(test, then, else)
 *   names                  whatever the caller provides, such as income
 *
 * Formulas work in whole currency units (12500 means 12 500 Kč), because that is what people type.
 * The caller turns the result into the smallest unit with `toMinor`, once.
 */
export class FormulaError extends Error {}

const LONGEST = 1000;
const FUNCTIONS = ['min', 'max', 'round', 'if'];

export function evaluate(source: string, names: Readonly<Record<string, number>>): number {
  // Without a limit, thousands of brackets would overflow the stack instead of giving a FormulaError.
  if (source.length > LONGEST) throw new FormulaError(`The formula is too long. Use at most ${LONGEST} characters`);
  const tokens = tokensOf(source);
  let at = 0;

  const unexpected = (token: string): FormulaError => {
    const afterNumber = /^\d/.test(tokens[at - 2] ?? '');
    if (token === ',' && /^\d/.test(tokens[at] ?? '')) return new FormulaError('Write decimals with a dot, such as 1.5');
    if (/^\d/.test(token) && afterNumber) return new FormulaError('Write numbers without spaces, such as 12500');
    return new FormulaError(`Unexpected ${token}`);
  };
  const take = (wanted: string) => {
    const token = tokens[at++];
    if (token === undefined) throw new FormulaError(`Missing ${wanted}`);
    if (token !== wanted) throw unexpected(token);
  };

  const atom = (): number => {
    const token = tokens[at++];
    if (token === undefined) throw new FormulaError('The formula is incomplete');
    if (token === '-') return -atom();
    let value: number;
    if (token === '(') {
      value = comparison();
      take(')');
    } else if (/^\d/.test(token)) value = Number(token);
    else if (/^[a-z_]/i.test(token)) value = tokens[at] === '(' ? call(token) : lookUp(token);
    else throw unexpected(token);
    while (tokens[at] === '%') {
      at++;
      value /= 100;
    }
    return value;
  };

  const lookUp = (name: string): number => {
    // Only the caller's own names, so "constructor" isn't one.
    const value = Object.prototype.hasOwnProperty.call(names, name) ? names[name] : undefined;
    if (value === undefined) throw new FormulaError(`Unknown name: ${name}`);
    return value;
  };

  const call = (name: string): number => {
    if (!FUNCTIONS.includes(name)) throw new FormulaError(`Unknown function: ${name}`);
    take('(');
    const values = [comparison()];
    while (tokens[at] === ',') {
      at++;
      values.push(comparison());
    }
    take(')');
    const [first = 0, second = 0, third = 0] = values;
    if (name === 'min') return Math.min(...values);
    if (name === 'max') return Math.max(...values);
    if (name === 'round') {
      if (values.length !== 1) throw new FormulaError('Use round with one value, such as round(income)');
      return roundHalfAway(first);
    }
    if (values.length !== 3) throw new FormulaError('Use if with three values, such as if(income > 100, 10, 0)');
    return first ? second : third;
  };

  const product = (): number => {
    let value = atom();
    while (tokens[at] === '*' || tokens[at] === '/') value = tokens[at++] === '*' ? value * atom() : value / atom();
    return value;
  };

  const sum = (): number => {
    let value = product();
    while (tokens[at] === '+' || tokens[at] === '-') value = tokens[at++] === '+' ? value + product() : value - product();
    return value;
  };

  const comparison = (): number => {
    const left = sum();
    const operator = tokens[at];
    if (operator !== '>=' && operator !== '<=' && operator !== '>' && operator !== '<') return left;
    at++;
    const right = sum();
    if (operator === '>=') return Number(left >= right);
    if (operator === '<=') return Number(left <= right);
    return Number(operator === '>' ? left > right : left < right);
  };

  const value = comparison();
  const extra = tokens[at++];
  if (extra !== undefined) throw unexpected(extra);
  if (!Number.isFinite(value)) throw new FormulaError('Cannot divide by zero');
  return value;
}

const tokensOf = (source: string): string[] => source.replace(/−/g, '-').match(/\d+(?:\.\d+)?|[a-z_]\w*|>=|<=|\S/gi) ?? [];

/** The names that a formula uses, each one once, such as base, target and performance. */
export function namesIn(source: string): string[] {
  const tokens = tokensOf(source);
  return [...new Set(tokens.filter((token, i) => /^[a-z_]/i.test(token) && tokens[i + 1] !== '('))];
}

/** Turns a result in whole units into the smallest unit. This is the one place where a calculation is rounded. */
export function toMinor(value: number): number {
  return roundHalfAway(value * 100);
}

/**
 * Halves go away from zero, so a deduction rounds like the same income. Decimals are slightly off in
 * a computer (1.005 * 100 is 100.49999999999999), so the noise after 15 digits is dropped first.
 */
export function roundHalfAway(value: number): number {
  const rounded = Math.round(Number(Math.abs(value).toPrecision(15)));
  return value < 0 && rounded !== 0 ? -rounded : rounded;
}

/** A number or formula with a name, which later formulas can use. */
export interface NamedValue {
  key: string;
  expression: string;
}

/**
 * Adds a name for later formulas. They run in order, so they can't form a loop. A name can be used
 * once: a value called `income` would otherwise quietly replace the real income.
 */
export function define(names: Record<string, number>, key: string, value: number): void {
  if (!/^[a-z_]\w*$/i.test(key)) throw new FormulaError(`Use only letters without accents, digits and _ in the name ${key}`);
  if (FUNCTIONS.includes(key) || key in names) throw new FormulaError(`The name ${key} is already used. Choose another one`);
  names[key] = value;
}
