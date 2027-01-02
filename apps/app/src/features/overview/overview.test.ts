import { taxTemplates, type SpendingItem } from '@love/core';
import { expect, test } from 'vitest';

import { sample } from '../../../../../packages/core/src/sample';
import type { PlanData } from '../plan/plan';
import { afterWhat, chosenPeriod, describeInvesting, describeMonths, describeOnce, endName, inPeriod, investedIn, isCountedBack, notCounted, inWholeThousands, isShown, linesOf, onceIn, overviewOf, periodName, spanName, spanOf, usedBars } from './overview';

const { streams, spending, postponements, taxes } = sample();
const data: PlanData = {
  streams,
  spending,
  postponements: postponements.map((one, i) => ({ ...one, id: String(i) })),
  setups: taxes.map(({ setup }) => setup),
  uses: [{ from: '2027-01', setupId: 'flat' }],
  unreadable: { spending: [], setups: [] },
};
const over = (changes: Partial<PlanData> = {}, span = spanOf('year', 2027, '2026-12')) => overviewOf({ ...data, ...changes }, span, 2027);

test('ranges', () => {
  expect(spanOf('year', 2027, '2027-05')).toEqual({ from: '2027-01', to: '2027-12' });
  expect(spanOf('back', 2027, '2027-05')).toEqual({ from: '2026-06', to: '2027-05' });
  expect(spanOf('+6', 2027, '2027-05')).toEqual({ from: '2027-05', to: '2027-10' });
  expect(spanOf('+12', 2027, '2027-05')).toEqual({ from: '2027-05', to: '2028-04' });
  expect(spanOf('+120', 2027, '2027-05')).toEqual({ from: '2027-05', to: '2037-04' });
  // In December the plan is already the next year, so nothing of it has passed.
  expect(spanOf('+6', 2027, '2026-12')).toEqual({ from: '2027-01', to: '2027-06' });
});

test('a range has a name', () => {
  expect(spanName(spanOf('back', 2027, '2026-12'))).toBe('Jan to Dec 2026');
  expect(spanName({ from: '2026-09', to: '2027-08' })).toBe('Sep 2026 to Aug 2027');
  expect(spanName({ from: '2026-09', to: '2026-09' })).toBe('September 2026');
});

test('the year of the design, without investing', () => {
  const { periods, byYear, lowest, runsOut, postponedTo } = over();
  expect(periods).toHaveLength(12);
  expect(byYear).toBe(false);
  expect(periods.at(-1)!.freeMoney).toBe(453_928_00 + 12 * 24_470_00);
  expect(lowest!.period).toBe('2027-01');
  expect(runsOut).toBeUndefined();
  expect(postponedTo).toBe(2028);
});

test('from 19 months on it is by year, and the lowest point is still a month', () => {
  expect(over({}, { from: '2027-01', to: '2028-06' }).periods).toHaveLength(18);
  const { periods, byYear, lowest } = over({}, { from: '2027-01', to: '2028-07' });
  expect(byYear).toBe(true);
  expect(periods.map(({ period }) => period)).toEqual(['2027', '2028']);
  expect(lowest!.period).toBe('2027-01');
});

test('free money goes on from the start, also in a range that begins later', () => {
  const start = { month: '2027-01', minor: 50_000_00 };
  const without = over({}, { from: '2027-06', to: '2027-08' }).periods;
  const having = over({ start }, { from: '2027-06', to: '2027-08' }).periods;
  expect(having.map(({ period }) => period)).toEqual(['2027-06', '2027-07', '2027-08']);
  expect(having.map(({ freeMoney }, i) => freeMoney - without[i]!.freeMoney)).toEqual([50_000_00, 50_000_00, 50_000_00]);
  // Months before the start are counted back from it.
  const later = over({ start: { month: '2027-04', minor: 1_00 } }).periods;
  expect(later).toHaveLength(12);
  expect(later[2]!.freeMoney).toBe(1_00);
  expect(later[1]!.freeMoney).toBe(1_00 - later[2]!.added);
  expect(later[3]!.freeMoney).toBe(1_00 + later[3]!.added);
  expect(over({ start: { month: '2029-01', minor: 0 } }).periods.at(-1)!.freeMoney).toBeLessThan(0);
});

test('says when free money runs out', () => {
  const car: SpendingItem = { id: 'car', name: 'Car', group: 'Extras', currency: 'CZK', amount: { minor: 400_000_00 }, schedule: { kind: 'once', month: '2027-04' } };
  const { runsOut, lowest } = over({ spending: [...spending, car] }, { from: '2027-01', to: '2029-12' });
  expect(runsOut).toBe('2027-04');
  expect(lowest!.period).toBe('2027-04');
});

test('without the taxes in use, everything else is still right', () => {
  const { problem, periods } = over({ setups: [] });
  expect(problem).toContain('is missing');
  expect(periods[0]!.taxes).toBe(0);
  expect(periods[0]!.toBank).toBe(145_500_00);
});

test('the chosen month, the current one, or the first', () => {
  const { periods } = over();
  expect(chosenPeriod(periods, '2027-03', '2027-05')!.period).toBe('2027-03');
  expect(chosenPeriod(periods, '2040-03', '2027-05')!.period).toBe('2027-05');
  expect(chosenPeriod(periods, undefined, '2026-12')!.period).toBe('2027-01');
  expect(chosenPeriod(over({}, { from: '2027-01', to: '2029-12' }).periods, '2027-03', '2028-05')!.period).toBe('2028');
  expect(chosenPeriod([], undefined, '2027-01')).toBeUndefined();
});

test('the list of a month has every color of the chart, and adds up', () => {
  const year = over();
  const lines = (month: string, taxed = true) => linesOf(year, chosenPeriod(year.periods, month, month)!, taxed, usedBars(data));
  expect(lines('2027-10').map(({ name, minor }) => [name, minor])).toEqual([
    ['Postponed to 2028', 28_500_00],
    ['On the invoice only', 8_000_00],
    ['Reaches your bank', 117_000_00],
    ['Taxes and regular expenses', -48_661_00],
    ['One-time expenses', 0], // Other months have some.
    ['Correction', 0],
  ]);
  const corrected = over({ corrections: [{ month: '2027-03', amount: { set: 5 } }, { month: '2027-06', amount: { by: 7 } }] });
  for (const period of [...year.periods, ...corrected.periods]) {
    const own = linesOf(year, period, true, usedBars(data)).filter(({ aside }) => !aside);
    expect(own.reduce((sum, { minor }) => sum + minor, 0)).toBe(period.added);
  }
  expect(lines('2027-10')[3]!.detail).toBe('Taxes 9\u00a0661, regular 39\u00a0000');
  expect(lines('2027-10')[0]!.detail).toBe('Moved to next year');
  expect(lines('2027-04', false)[3]!.name).toBe('Regular expenses');
});

test('the list has the same colors in every range, also the ones that are 0 there', () => {
  const all = ['dashed', 'stripes', 'chartIncome', 'chartSpending', 'chartOnce', 'chartInvesting', 'ink'];
  const withoutInvesting = all.filter((bar) => bar !== 'chartInvesting');
  const rates = { EUR: 24.47 };
  expect(usedBars(data)).toEqual(withoutInvesting);
  expect(usedBars({ ...data, autoInvest, rates })).toEqual(all);
  expect(usedBars({ ...data, autoInvest })).toEqual(withoutInvesting); // Not counted without a rate.
  expect(usedBars({ streams: [], postponements: [] })).toEqual(['chartIncome', 'chartSpending', 'chartOnce', 'ink']);
});

test('what an employer takes is missing from what reaches the bank', () => {
  const page = over({ setups: [{ ...taxes[0]!.setup, id: 'flat', ...taxTemplates.employee, rules: [...taxTemplates.employee.rules] }] });
  const [first] = page.periods;
  expect(first!.withheld).toBeGreaterThan(0);
  const bank = linesOf(page, first!, true, usedBars(data)).find(({ bar }) => bar === 'chartIncome')!;
  expect(bank.detail).toMatch(/^Your employer takes .* of taxes$/);
  expect(bank.minor).toBe(first!.toBank);
});

test('money moved inside the year is not postponed to a year', () => {
  const [move] = data.postponements;
  const { postponedTo } = over({ postponements: [{ ...move!, to: '2027-12' }] });
  expect(postponedTo).toBeUndefined();
});

test('names and thousands', () => {
  expect([periodName('2027-01', 2027), periodName('2028-01', 2027), periodName('2028', 2027)]).toEqual(['January', 'January 2028', '2028']);
  expect([72_369_00, -400_00, -3_200_00, 1_394_500_00, 12_345_678_00].map(inWholeThousands)).toEqual(['72', '0', '−3', '1\u00a0395', '12\u00a0346']);
});

test('one-time spending of a month or a year', () => {
  const names = (period: string, first = '2027-01', to = '2028-12') => onceIn(spending, period, { from: first, to }).map(({ item }) => item.name);
  expect(names('2027')).toEqual(['Summer holiday', 'New laptop']); // The biggest first.
  expect(names('2027-07')).toEqual(['Summer holiday']);
  expect(names('2027', '2027-05')).toEqual(['Summer holiday']);
  expect(names('2028')).toEqual([]);
});

test('a one-time expense that repeats until a month is one line, with all that is paid', () => {
  const [laptop] = spending.filter(({ name }) => name === 'New laptop');
  const sofa: (typeof spending)[number] = { ...laptop!, id: 'sofa', name: 'Sofa', amount: { minor: 10_000_00, changes: [{ from: '2027-06', minor: 12_000_00 }] }, schedule: { kind: 'repeat', every: 1, from: '2027-05', to: '2028-01' }, oneTime: true };
  const once = (period: string, to = '2028-12') => onceIn([sofa, { ...sofa, oneTime: false }], period, { from: '2027-01', to }).map(({ minor, months }) => [minor / 100, describeMonths(months)]);
  expect([once('2027-05'), once('2027-06'), once('2027-04')]).toEqual([[[10_000, 'May']], [[12_000, 'June']], []]);
  expect([once('2027'), once('2027', '2027-06'), once('2028')]).toEqual([[[94_000, 'May to Dec']], [[22_000, 'May to Jun']], [[12_000, 'January']]]);
  expect(describeMonths(['2027-01', '2027-07'])).toBe('Jan, Jul');
});

test('how much of what is left the one-time expenses take', () => {
  const about = (added: number, oneTimeSpending: number, short?: boolean, period = '2027-07') => {
    const { share, text } = describeOnce({ period, added: added * 100, oneTimeSpending: oneTimeSpending * 100 }, short);
    return [share, text.replaceAll('\u00a0', ' ')];
  };
  expect(about(44_369, 28_000)).toEqual([28_000 / 72_369, 'Takes 28 000 of the 72 369 Kč left this month.']);
  expect(about(-5_161, 102_000)).toEqual([102_000 / 96_839, '5 161 Kč more than the 96 839 Kč left this month.']);
  expect(about(0, 1_000)).toEqual([1, 'Takes 1 000 of the 1 000 Kč left this month.']);
  expect(about(72_369, 0)).toEqual([0, '72 369 Kč is left this month.']);
  expect(about(-26_661, 0)).toEqual([0, 'Nothing is left this month.']);
  expect(about(-26_661, 500)).toEqual([2, 'Nothing is left this month, so free money covers it.']);
  expect(about(900, 100, false, '2027')[1]).toBe('Takes 100 of the 1 000 Kč left this year.');
  expect(about(900, 100, true)[1]).toBe('Takes 100 of the 1 000 Kč left.');
});

test('the month in a title', () => {
  const shown = { from: '2027-09', to: '2032-08' };
  expect([inPeriod('2027-07', 2027, undefined), inPeriod('2028-01', 2027, undefined), inPeriod('2028', 2027, shown), inPeriod('2027', 2027, shown)]).toEqual([
    'in July', 'in January 2028', 'in 2028', 'from Sep to Dec 2027',
  ]);
  expect([inPeriod('2027-07', 2027, undefined, true), inPeriod('2028-01', 2027, undefined, true), inPeriod('2028', 2027, shown, true)]).toEqual(['in Jul', 'in Jan 2028', 'in 2028']);
});

test('a year that the range has only a part of says which part', () => {
  const { periods, shown } = over({}, spanOf('+60', 2027, '2027-09'));
  const all = periods.map(({ period }) => period);
  expect(shown).toEqual({ from: '2027-09', to: '2032-08' });
  expect(all.map((period) => periodName(period, 2027, shown))).toEqual(['Sep to Dec 2027', '2028', '2029', '2030', '2031', 'Jan to Aug 2032']);
  // The year still ends in December when it only starts later.
  expect(all.map((period) => endName(period, 2027, shown))).toEqual(['2027', '2028', '2029', '2030', '2031', 'August 2032']);
  expect(periodName('2027', 2027, { from: '2025-01', to: '2027-01' })).toBe('January 2027');
  expect(endName('2027-05', 2027, shown)).toBe('May');
});

const autoInvest = { currency: 'EUR', monthly: 1_000_00, day: 20, goal: 500_000_00, until: '2038-04-08', split: [{ name: 'World', share: 100, yearlyReturn: 0.1 }] };

test('investing is taken off free money at the exchange rate, and only when there is one', () => {
  const rates = { EUR: 24.47 };
  const [before] = over().periods;
  const [january] = over({ autoInvest, rates }).periods;
  expect(january).toMatchObject({ investing: 24_470_00, freeMoney: before!.freeMoney - 24_470_00 });
  expect(over({ autoInvest }).periods[0]).toEqual(before);
  expect(notCounted({ autoInvest })).toMatch(/^€1\u00a0000 of investing every month isn’t counted/);
  expect([notCounted({ autoInvest, rates }), notCounted({}), notCounted({ autoInvest: { ...autoInvest, currency: 'CZK' } })]).toEqual([undefined, undefined, undefined]);
  expect([afterWhat(false, false), afterWhat(true, false), afterWhat(true, true), afterWhat(true, true, true)]).toEqual([
    'After expenses', 'After taxes and expenses', 'After taxes, expenses and investing', 'After taxes, expenses, investing and savings',
  ]);
});

test('savings are taken off free money, and come back when they are taken out', () => {
  const move = (month: string, minor: number, fromFreeMoney = true) => ({ id: month, month, minor, fromFreeMoney });
  const savings = [{ id: 'a', name: 'Car', currency: 'CZK', opening: 50_000_00, goal: 0, plans: [], moves: [move('2027-02', 20_000_00), move('2027-03', -5_000_00), move('2027-04', 300_00, false)] }];
  const before = over();
  const after = over({ savings });
  const less = before.periods.map(({ freeMoney }, i) => freeMoney - after.periods[i]!.freeMoney);
  expect(less).toEqual([0, 20_000_00, ...Array<number>(10).fill(15_000_00)]);
  const bars = usedBars({ ...data, savings });
  expect(bars.slice(-2)).toEqual(['chartSavings', 'ink']);
  const lines = (at: number) => linesOf(after, after.periods[at]!, true, bars);
  expect([0, 1, 2].map((at) => lines(at).find(({ bar }) => bar === 'chartSavings'))).toMatchObject([
    { minor: 0 }, { minor: -20_000_00, detail: 'Put into savings' }, { minor: 5_000_00, detail: 'Taken out of savings' },
  ]);
  for (const period of after.periods) expect(linesOf(after, period, true, bars).filter(({ aside }) => !aside).reduce((sum, { minor }) => sum + minor, 0)).toBe(period.added);
  // The list of a month has only what its chart has, and always the correction.
  expect(lines(0).filter(isShown).map(({ name }) => name)).toEqual(['On the invoice only', 'Reaches your bank', 'Taxes and regular expenses', 'Correction']);
  expect(isShown({ bar: 'chartInvesting', minor: 0, overridden: true })).toBe(true);
});

test('says why investing is different in some months', () => {
  const shown = { from: '2027-01', to: '2027-12' };
  const auto = { ...autoInvest, from: '2027-02', overrides: [{ from: '2027-05', to: '2027-07', monthly: 0 }, { from: '2027-12', to: '2027-12', monthly: 3_000_00 }] };
  const about = (period: string, range = shown) => describeInvesting(auto, period, range);
  expect(about('2027-01')).toEqual({ detail: 'Starts in February 2027' });
  expect(about('2027-02')).toEqual({ detail: 'Sent to your investments' });
  expect(about('2027-05')).toEqual({ detail: 'Paused by an override', overridden: true });
  expect(about('2027-12')).toEqual({ detail: '€3\u00a0000 instead of €1\u00a0000', overridden: true });
  expect([about('2027'), about('2027', { from: '2027-07', to: '2030-12' }), about('2027', { from: '2027-08', to: '2030-12' }), about('2028', { from: '2027-01', to: '2030-12' })].map(({ detail }) => detail)).toEqual([
    'Overrides in 4 months', 'Overrides in 2 months', 'An override in 1 month', 'Sent to your investments',
  ]);
  // An override without an end doesn't go on after the goal date.
  expect(describeInvesting({ ...auto, overrides: [{ from: '2027-05', monthly: 0 }] }, '2039', { from: '2027-01', to: '2040-12' })).toEqual({ detail: 'Sent to your investments' });
  expect(describeInvesting(undefined, '2027-05', shown)).toEqual({ detail: 'Sent to your investments' });
  // The line stays, and says so, when nothing at all is invested in the range.
  const invests = { autoInvest: { ...auto, overrides: [{ from: '2027-01', monthly: 0 }] }, rates: { EUR: 24.47 } };
  const page = over(invests);
  expect(linesOf(page, page.periods[0]!, true, usedBars({ ...data, ...invests }), describeInvesting({ ...auto, overrides: [{ from: '2027-01', monthly: 0 }] }, '2027-01', shown)).at(-2)).toMatchObject({ name: 'Investing', minor: 0, overridden: true });
});

test('total invested at the end of a month or a year', () => {
  const portfolio = { value: 10_000_00, currency: 'EUR' };
  const at = (period: string, shown = { from: '2027-01', to: '2027-12' }) => investedIn({ autoInvest, rates: { EUR: 25 } }, portfolio, period, shown, '2026-12-28');
  const january = at('2027-01')!;
  expect(january.value - january.growth).toBe(275_000_00);
  expect(january.growth).toBeGreaterThan(0);
  expect(at('2027')).toEqual(at('2027-12'));
  expect(at('2027', { from: '2027-01', to: '2027-05' })).toEqual(at('2027-05'));
  expect(investedIn({ autoInvest }, portfolio, '2027-01', undefined, '2026-12-28')).toBeUndefined();
  expect(investedIn({ autoInvest, rates: { EUR: 25 } }, undefined, '2027-01', undefined, '2026-12-28')).toBeUndefined();
});

test('a month is counted back until free money is known, unless it was set', () => {
  const set = [{ month: '2026-08', amount: { set: 1 } }, { month: '2026-07', amount: { by: 1 } }];
  const back = (corrections: PlanData['corrections'], ...periods: string[]) => periods.map((period) => isCountedBack(period, over({ corrections }), corrections));
  expect(back(undefined, '2026-12', '2027-01', '2026', '2027')).toEqual([true, false, true, false]);
  expect(back(set, '2026-07', '2026-08', '2026-09', '2025', '2026')).toEqual([true, false, false, true, false]);
  // Being below zero before that is no warning.
  expect(over({ corrections: [{ month: '2027-06', amount: { set: 1_000_00 } }] }).runsOut).toBeUndefined();
});
