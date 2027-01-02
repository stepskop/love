import { describe, expect, test } from 'vitest';

import {
  averageMonth, calculatePlan, calculateTaxYear, comingUp, firstKnown, groupByYear, isOneTime, lowestPoint, NO_TAXES, spendingByMonth, spendingPlan, spendingShares, taxesInUse, useSetupFrom, warningsFor,
  type Plan, type Schedule, type SpendingItem,
} from './index';
import { sample, setup } from './sample';

const whole = (minor: number) => minor / 100;
const month = (plan: Plan, name: string) => calculatePlan(plan, name).months.at(-1)!;
/** Nothing but the given parts, to see one thing at a time. */
const bare = (parts: Partial<Plan>): Plan => ({ ...sample(), postponements: [], streams: [], taxes: [], spending: [], investing: [], ...parts });
const pay = (minor: number, currency = 'CZK', from = '2027-01'): Plan['streams'] => [
  {
    id: 'job',
    name: 'Job',
    currency,
    paidAfter: 0,
    items: [{ id: 'pay', name: 'Pay', amount: { minor }, schedule: { kind: 'repeat', every: 1, from }, reachesBank: true }],
  },
];

describe('the sample year in the design', () => {
  const { months, taxes } = calculatePlan(sample(), '2028-01');

  test('where January goes', () =>
    expect(months[0]).toEqual({
      period: '2027-01',
      invoiced: 153_500_00,
      invoiceOnly: 8_000_00,
      withheld: 0,
      toBank: 145_500_00,
      taxes: 9_661_00,
      regularSpending: 39_000_00,
      oneTimeSpending: 0,
      investing: 24_470_00,
      savings: 0,
      correction: 0,
      added: 72_369_00,
      freeMoney: 72_369_00,
      postponed: 0,
    }));

  test('free money under every month of the chart', () => {
    const thousands = months.slice(0, 12).map(({ freeMoney }) => Math.round(freeMoney / 100_000));
    expect(thousands).toEqual([72, 116, 145, 189, 233, 292, 330, 373, 417, 461, 505, 454]);
    // 1 394 500 to the bank − 115 932 taxes − 531 000 spending − 293 640 investing
    expect(months[11]!.freeMoney).toBe(453_928_00);
  });

  test('postponed money leaves its month and arrives in January', () => {
    expect(months[9]!.postponed).toBe(28_500_00);
    expect(months[11]!.postponed).toBe(103_000_00);
    expect(months[12]!.invoiced).toBe(153_500_00 + 131_500_00);
  });

  test('warnings and the lowest point', () => {
    expect(months.map(warningsFor).map((warnings) => warnings.length)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]);
    expect(warningsFor(months[11]!)).toEqual(['more_out_than_in']);
    expect(lowestPoint(months)!.period).toBe('2027-01');
    expect(lowestPoint([])).toBeUndefined();
  });

  test('next taxes by due date', () => expect(taxes.slice(0, 3).map((tax) => tax.dueOn)).toEqual(['2027-01-20', '2027-02-20', '2027-03-20']));

  test('the yearly limit', () =>
    expect(calculateTaxYear(sample(), 2027, sample().taxes[0]!)).toMatchObject({
      income: 1_482_500_00,
      postponed: 131_500_00,
      limit: 1_500_000_00,
      leftToLimit: 17_500_00,
    }));

  test('without postponing, income is over the limit', () =>
    expect(calculateTaxYear({ ...sample(), postponements: [] }, 2027, sample().taxes[0]!)).toMatchObject({ leftToLimit: -114_000_00, postponed: 0 }));

  test.each([
    ['flat', 115_932, 7.8, 106_547],
    ['expenses', 195_202, 13.2, 99_942],
    ['employee', 363_505, 24.5, 85_916],
  ] as const)('compares %s', (name, tax, share, kept) => {
    const result = calculateTaxYear(sample(), 2027, { setup: setup(name), streams: 'all', from: '2027-01' });
    expect(Math.round(whole(result.taxes))).toBe(tax);
    expect(Math.round(result.shareOfIncome * 1000) / 10).toBe(share);
    expect(Math.round(whole(result.keptPerMonth))).toBe(kept);
    expect(Math.abs(result.kept - 12 * result.keptPerMonth)).toBeLessThanOrEqual(6); // Rounded once, at the end.
  });
});

describe('longer ranges', () => {
  test('later years repeat what is regular', () => {
    const { months } = calculatePlan(sample(), '2036-12');
    expect(months).toHaveLength(120);
    // A normal year: 1 518 000 to the bank − 115 932 − 468 000 − 293 640. One-time items don't repeat.
    const years = groupByYear(months);
    expect(years.map((year) => year.period)).toEqual(['2027', '2028', '2029', '2030', '2031', '2032', '2033', '2034', '2035', '2036']);
    expect(years[5]!.added).toBe(((95_000 + 22_000) * 12 + 28_500 * 4 - 115_932 - 468_000 - 293_640) * 100);
    expect(years[5]!.oneTimeSpending).toBe(0);
    expect(years[0]).toMatchObject({ invoiced: 1_482_500_00, postponed: 131_500_00, freeMoney: 453_928_00 });
    expect(years.at(-1)!.freeMoney).toBe(years.reduce((sum, year) => sum + year.added, 0));
  });

  test('a shorter range gives the same months', () =>
    expect(calculatePlan(sample(), '2027-07').months).toEqual(calculatePlan(sample(), '2030-12').months.slice(0, 7)));
});

describe('free money', () => {
  test('starts with what is already there', () => {
    expect(month(bare({ have: { month: '2027-01', minor: 5_000_00 }, streams: pay(100_00) }), '2027-02').freeMoney).toBe(5_200_00);
    expect(warningsFor(month(bare({ have: { month: '2027-01', minor: -1 } }), '2027-01'))).toEqual(['below_zero']);
  });

  describe('with corrections', () => {
    /** 100 comes every month from January 2026, and there were 1 000 on 1 January 2027. */
    const plan = (corrections: Plan['corrections'], more: Partial<Plan> = {}) => bare({ streams: pay(100_00, 'CZK', '2026-01'), have: { month: '2027-01', minor: 1_000_00 }, corrections, ...more });
    const ends = (of: Plan, to = '2027-04') => calculatePlan(of, to).months.map(({ freeMoney }) => whole(freeMoney));
    const corrected = (of: Plan, to = '2027-04') => calculatePlan(of, to).months.map(({ correction }) => whole(correction));

    test('a set amount is the end of its month, and later months count from it', () => {
      const set = plan([{ month: '2027-02', amount: { set: 900_00 } }]);
      expect(ends(set)).toEqual([1_100, 900, 1_000, 1_100]);
      expect(corrected(set)).toEqual([0, -300, 0, 0]);
      expect(month(set, '2027-02').added).toBe(-200_00);
    });

    test('more or less than planned is added to the plan, and goes on in later months', () => {
      const by = plan([{ month: '2027-02', amount: { by: -50_00 } }, { month: '2027-03', amount: { by: 20_00 } }]);
      expect(ends(by)).toEqual([1_100, 1_150, 1_270, 1_370]);
      expect(corrected(by)).toEqual([0, -50, 20, 0]);
    });

    test('months before the first known amount are counted back from it', () => {
      const back = plan([], { start: '2026-10' });
      expect(ends(back, '2027-01')).toEqual([800, 900, 1_000, 1_100]);
      expect(firstKnown(back)).toBe('2026-12');
      // More was spent in November, so there was more before it.
      expect(ends(plan([{ month: '2026-11', amount: { by: -50_00 } }], { start: '2026-10' }), '2027-01')).toEqual([850, 900, 1_000, 1_100]);
      expect(ends(plan([{ month: '2026-12', amount: { by: -50_00 } }], { start: '2026-10' }), '2027-01')).toEqual([850, 950, 1_000, 1_100]);
    });

    test('what someone had is made up for in the month before it, when an earlier amount is known', () => {
      const earlier = plan([{ month: '2026-10', amount: { set: 500_00 } }], { start: '2026-09' });
      expect(ends(earlier, '2027-01')).toEqual([400, 500, 600, 1_000, 1_100]);
      expect(corrected(earlier, '2027-01')).toEqual([0, 0, 0, 300, 0]);
    });

    test('a set amount in the month before counts more than what someone had', () =>
      expect(ends(plan([{ month: '2026-12', amount: { set: 2_000_00 } }], { start: '2026-11' }), '2027-01')).toEqual([1_900, 2_000, 2_100]));

    test('a range gives the same months wherever it starts and ends', () => {
      const corrections: Plan['corrections'] = [{ month: '2026-06', amount: { set: 10_00 } }, { month: '2026-09', amount: { by: 5_00 } }, { month: '2027-03', amount: { set: -7_00 } }];
      const all = calculatePlan(plan(corrections, { start: '2026-01' }), '2027-12').months;
      for (const [from, to] of [['2026-01', '2026-03'], ['2026-08', '2026-10'], ['2027-02', '2027-05'], ['2027-06', '2027-12']] as const) {
        expect(calculatePlan(plan(corrections, { start: from }), to).months).toEqual(all.filter(({ period }) => period >= from && period <= to));
      }
      for (const [i, { freeMoney, added }] of all.entries()) if (i > 0) expect(freeMoney).toBe(all[i - 1]!.freeMoney + added);
      const [first, second] = groupByYear(all);
      expect(second!.freeMoney).toBe(first!.freeMoney + second!.added);
      expect(second!.correction).toBe(all.slice(12).reduce((sum, one) => sum + one.correction, 0));
    });

    test('without an amount that is known, free money is 0 before the start', () => expect(ends(bare({ streams: pay(100_00), corrections: [{ month: '2027-02', amount: { by: 1_00 } }] }), '2027-02')).toEqual([100, 201]));

    test('taxes, the limit and the averages stay as they were', () => {
      const before = sample();
      const after: Plan = { ...before, corrections: [{ month: '2027-03', amount: { set: 1_000_000_00 } }, { month: '2027-05', amount: { by: -40_000_00 } }] };
      expect(calculatePlan(after, '2028-12').taxes).toEqual(calculatePlan(before, '2028-12').taxes);
      expect(averageMonth(after, 2027)).toEqual(averageMonth(before, 2027));
      expect(calculateTaxYear(after, 2027, after.taxes[0]!)).toEqual(calculateTaxYear(before, 2027, before.taxes[0]!));
      expect(comingUp(after, '2027-02-03', 9)).toEqual(comingUp(before, '2027-02-03', 9));
    });
  });

  test('an invoice from December that is paid in January counts in the new year, for free money and for the limit', () => {
    const streams = pay(100_000_00);
    streams[0]!.paidAfter = 1;
    const plan: Plan = { ...sample(), streams, postponements: [], taxes: [], spending: [], investing: [] };
    const { months } = calculatePlan(plan, '2028-01');
    expect(months[0]!.toBank).toBe(0); // There was no invoice in December 2026.
    expect(months.at(-1)).toMatchObject({ period: '2028-01', toBank: 100_000_00, postponed: 0 });
    const use = sample().taxes[0]!;
    expect(calculateTaxYear(plan, 2027, use).income).toBe(1_100_000_00);
    expect(calculateTaxYear(plan, 2028, use).income).toBe(1_200_000_00);
  });

  test('yearly taxes are paid in the next year', () => {
    const plan = bare({ streams: pay(100_000_00), taxes: [{ setup: setup('expenses'), streams: 'all', from: '2027-01' }] });
    const { months } = calculatePlan(plan, '2028-12');
    expect(months.filter((one) => one.taxes !== 0).map((one) => one.period)).toEqual(['2028-04', '2028-05']);
    // Profit 480 000: 72 000 − 30 840, then 77 088 and 41 856.
    expect(months[15]!.taxes).toBe(41_160_00);
    expect(months[16]!.taxes).toBe(118_944_00);
  });

  test('the first year pays the taxes of the year before, when that income is in the plan', () => {
    const taxes: Plan['taxes'] = [{ setup: setup('expenses'), streams: 'all', from: '2026-01' }];
    expect(month(bare({ streams: pay(100_000_00, 'CZK', '2026-01'), taxes }), '2027-04').taxes).toBe(41_160_00);
  });

  test('a plan that starts in the middle of a year still counts the whole year for taxes', () => {
    const plan = bare({ start: '2027-07', streams: pay(100_000_00), taxes: [{ setup: setup('expenses'), streams: 'all', from: '2027-01' }] });
    const { months } = calculatePlan(plan, '2028-04');
    expect(months[0]).toMatchObject({ period: '2027-07', freeMoney: 100_000_00 });
    expect(months.at(-1)!.taxes).toBe(41_160_00);
  });

  test('an employer takes the taxes before the money arrives', () => {
    const plan = bare({ streams: pay(95_000_00), taxes: [{ setup: setup('employee'), streams: 'all', from: '2027-01' }] });
    expect(month(plan, '2027-01')).toMatchObject({ invoiced: 95_000_00, withheld: 22_700_00, toBank: 72_300_00, taxes: 0, freeMoney: 72_300_00 });
  });

  test('a job and a business side by side, each with its own taxes', () => {
    const plan = sample();
    plan.streams = [...pay(95_000_00), ...plan.streams];
    plan.taxes = [
      { setup: setup('employee'), streams: ['job'], from: '2027-01' },
      { setup: setup('flat'), streams: ['northwind', 'lumen'], from: '2027-01' },
    ];
    expect(month(plan, '2027-01').freeMoney).toBe(72_369_00 + 72_300_00);
    expect(calculateTaxYear(plan, 2027, plan.taxes[1]!).income).toBe(1_482_500_00);
  });

  test('new rates from January don’t change the old year', () => {
    const plan = sample();
    const next = setup('flat');
    next.rules[0] = { ...next.rules[0]!, amount: { kind: 'fixed', minor: 10_000_00 } };
    plan.taxes = [
      { ...plan.taxes[0]!, to: '2027-12' },
      { setup: next, streams: 'all', from: '2028-01' },
    ];
    const { months } = calculatePlan(plan, '2028-01');
    expect(months.slice(-2).map((one) => one.taxes)).toEqual([9_661_00, 10_000_00]);
  });

  test('other currencies use the rate in the plan', () => {
    const rates = { EUR: 25 };
    const investing: Plan['investing'] = [
      { id: 'auto', name: 'AutoInvest', amount: { minor: 100_00, currency: 'EUR' }, schedule: { kind: 'repeat', every: 1, from: '2027-01' } },
    ];
    expect(month(bare({ rates, streams: pay(1_000_00, 'EUR'), investing }), '2027-01')).toMatchObject({
      invoiced: 25_000_00,
      investing: 2_500_00,
      freeMoney: 22_500_00,
    });
    expect(() => calculatePlan(bare({ streams: pay(1, 'EUR') }), '2027-01')).toThrow('Add an exchange rate for EUR');
    // A koruna setup in a euro plan.
    const euro = bare({ currency: 'EUR', rates: { CZK: 0.04 }, streams: pay(4_000_00, 'EUR'), taxes: [{ setup: setup('employee'), streams: 'all', from: '2027-01' }] });
    expect(month(euro, '2027-01').withheld).toBe(961_20);
  });

  test('spending can change from a month on, and yearly items are paid in their month', () => {
    const plan = bare({
      spending: [
        { id: 'a', name: 'Rent', group: 'Home', currency: 'CZK', amount: { minor: 750_00, changes: [{ from: '2027-03', minor: 800_00 }] }, schedule: { kind: 'repeat', every: 1, from: '2027-01' } },
        { id: 'b', name: 'Insurance', group: 'Home', currency: 'CZK', amount: { minor: 1_200_00 }, schedule: { kind: 'repeat', every: 12, from: '2027-02' } },
      ],
    });
    expect(calculatePlan(plan, '2027-03').months.map((one) => one.regularSpending)).toEqual([750_00, 1_950_00, 800_00]);
    // 2 × 750 + 10 × 800 + 1 200
    expect(averageMonth(plan, 2027).regular).toBe(891_67);
    expect(averageMonth(plan, 2028).regular).toBe(900_00);
  });

  test('income after tax is without all taxes for the year, also those paid in the next one', () => {
    const plan: Plan = { ...sample(), taxes: [{ setup: setup('expenses'), streams: 'all', from: '2027-01' }] };
    expect(calculatePlan(plan, '2027-12').months.every((one) => one.taxes === 0)).toBe(true);
    expect(averageMonth(plan, 2027).income).toBe(calculateTaxYear(plan, 2027, plan.taxes[0]!).keptPerMonth);
    const employee: Plan = { ...sample(), taxes: [{ setup: setup('employee'), streams: 'all', from: '2027-01' }] };
    expect(averageMonth(employee, 2027).income).toBe(calculateTaxYear(employee, 2027, employee.taxes[0]!).keptPerMonth);
  });

  test('each setup is used until the next one, and earlier months stay as they were', () => {
    const [flat, employee] = [setup('flat'), setup('employee')];
    let uses = useSetupFrom([], '2027-01', 'flat');
    uses = useSetupFrom(uses, '2027-07', 'employee');
    const plan = bare({ streams: pay(50_000_00), taxes: taxesInUse(uses, [flat, employee]) });
    expect(plan.taxes.map(({ setup, from, to }) => [setup.id, from, to])).toEqual([['flat', '2027-01', '2027-06'], ['employee', '2027-07', undefined]]);
    const { months } = calculatePlan(plan, '2027-07');
    expect(months.slice(-2).map(({ taxes, withheld }) => [taxes, withheld])).toEqual([[9_661_00, 0], [0, 10_730_00]]);
    // Back to the first one: nothing is left of the change.
    expect(useSetupFrom(uses, '2027-07', 'flat')).toEqual([{ from: '2027-01', setupId: 'flat' }]);
    expect(useSetupFrom(uses, '2027-01', 'employee')).toEqual([{ from: '2027-01', setupId: 'employee' }]);
    expect(() => taxesInUse(uses, [flat])).toThrow('What you use now is missing');
  });

  test('taxes can end, and start again', () => {
    const flat = setup('flat');
    const uses = useSetupFrom(useSetupFrom(useSetupFrom([], '2027-01', 'flat'), '2027-03', NO_TAXES), '2027-06', 'flat');
    const plan = bare({ streams: pay(50_000_00), taxes: taxesInUse(uses, [flat]) });
    expect(calculatePlan(plan, '2027-07').months.map(({ taxes }) => taxes)).toEqual([9_661_00, 9_661_00, 0, 0, 0, 9_661_00, 9_661_00]);
  });

  test('an average month of the year is the one in the design', () => {
    expect(averageMonth(sample(), 2027)).toEqual({ income: 106_547_33, regular: 39_000_00, oneTime: 5_250_00, free: 62_297_33 });
  });
});

describe('expenses', () => {
  const spend = (name: string, whole: number, schedule: Schedule, more: Partial<SpendingItem> = {}): SpendingItem =>
    ({ id: name, name, group: 'Home', currency: 'CZK', amount: { minor: whole * 100 }, schedule, ...more });
  const monthly = (from: string, to?: string): Schedule => ({ kind: 'repeat', every: 1, from, ...(to && { to }) });
  const yearly = (from: string, to?: string): Schedule => ({ kind: 'repeat', every: 12, from, ...(to && { to }) });
  const perMonth = (item: SpendingItem, month: string) => spendingPlan(bare({ spending: [item] }), month).perMonth / 100;

  test('one that is paid once is always one-time, and one that repeats only when it says so', () => {
    expect([isOneTime(spend('Sofa', 1, { kind: 'once', month: '2027-01' })), isOneTime(spend('Sofa', 1, { kind: 'once', month: '2027-01' }, { oneTime: false }))]).toEqual([true, true]);
    // A regular one with an end stays regular.
    expect([isOneTime(spend('Gym', 1, monthly('2027-01', '2027-06'))), isOneTime(spend('Sofa', 1, monthly('2027-01', '2027-06'), { oneTime: true }))]).toEqual([false, true]);
  });

  test('one-time expenses that repeat until a month are taken off free money as one-time ones', () => {
    const plan = bare({ spending: [spend('Rent', 100, monthly('2027-01')), spend('Sofa', 30, monthly('2027-02', '2027-03'), { oneTime: true })] });
    const { months } = calculatePlan(plan, '2027-04');
    expect(months.map(({ regularSpending, oneTimeSpending }) => [regularSpending, oneTimeSpending])).toEqual([[100_00, 0], [100_00, 30_00], [100_00, 30_00], [100_00, 0]]);
    expect(months.at(-1)!.freeMoney).toBe(-460_00);
    expect(spendingByMonth(plan, 2027).slice(0, 2)).toEqual([{ month: '2027-01', regular: 100_00, oneTime: 0 }, { month: '2027-02', regular: 100_00, oneTime: 30_00 }]);
    expect(averageMonth(plan, 2027)).toMatchObject({ regular: 100_00, oneTime: 5_00 });
  });

  test('the plan of the design', () => {
    expect(spendingPlan(sample(), '2027-04')).toEqual({
      perMonth: 39_000_00,
      groups: [{ name: 'Home', perMonth: 22_700_00 }, { name: 'Everyday', perMonth: 13_400_00 }, { name: 'Extras', perMonth: 2_900_00 }],
    });
  });

  test('the shares of a year, with one-time expenses together', () => {
    const { groups, oneTime } = spendingShares(sample(), 2027);
    expect([...groups].map(([name, share]) => [name, Math.round(share * 100)])).toEqual([['Home', 51], ['Everyday', 30], ['Extras', 7]]);
    expect(oneTime).toBeCloseTo(63 / 531);
    expect(spendingShares(bare({}), 2027)).toEqual({ groups: new Map(), oneTime: 0 });
  });

  test('the plan counts what goes on in a month, with the price of that month', () => {
    const rent = { ...spend('Rent', 100, monthly('2027-02', '2027-05')), amount: { minor: 100_00, changes: [{ from: '2027-04', minor: 120_00 }] } };
    expect(['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'].map((month) => perMonth(rent, month))).toEqual([0, 100, 100, 120, 120, 0]);
    expect(perMonth(spend('Sofa', 30, monthly('2027-01', '2027-12'), { oneTime: true }), '2027-03')).toBe(0);
  });

  test('a yearly expense counts as a twelfth, also in the year before its first payment', () => {
    const gifts = spend('Gifts', 1_200, yearly('2027-12', '2029-12'));
    expect(['2026-12', '2027-01', '2027-12', '2028-05', '2029-12', '2030-01'].map((month) => perMonth(gifts, month))).toEqual([0, 100, 100, 100, 100, 0]);
    expect(perMonth(spend('Water', 300, { kind: 'repeat', every: 3, from: '2027-03' }), '2027-01')).toBe(100);
    expect(perMonth(spend('Insurance', 600, { kind: 'months', months: [1, 7], from: '2027-01' }), '2027-03')).toBe(100);
  });

  test('a third of something is rounded only at the end', () => {
    const every = (id: string) => spend(id, 1, { kind: 'repeat', every: 3, from: '2027-01' });
    expect(spendingPlan(bare({ spending: [every('a'), every('b'), every('c')] }), '2027-01')).toEqual({ perMonth: 100, groups: [{ name: 'Home', perMonth: 100 }] });
  });
});

describe('coming up', () => {
  test('what arrives in a month by stream, then its taxes by day, without what is only on the invoice', () => {
    expect(comingUp(sample(), '2027-01-20', 4)).toEqual([
      { kind: 'income', month: '2027-01', streamId: 'northwind', minor: 123_500_00 },
      { kind: 'income', month: '2027-01', streamId: 'lumen', minor: 22_000_00 },
      { kind: 'tax', dueOn: '2027-01-20', setupId: 'flat', name: 'Monthly payment', minor: -9_661_00 },
      { kind: 'income', month: '2027-02', streamId: 'northwind', minor: 95_000_00 },
    ]);
    // The day after, the tax is paid.
    expect(comingUp(sample(), '2027-01-21', 3)[2]).toMatchObject({ kind: 'income', month: '2027-02' });
  });

  test('postponed money comes in its new month', () => {
    const [northwind] = comingUp(sample(), '2027-12-21', 9).filter((one) => one.kind === 'income' && one.month === '2028-01');
    expect(northwind).toMatchObject({ streamId: 'northwind', minor: 123_500_00 + 28_500_00 + 95_000_00 });
    expect(comingUp(sample(), '2027-12-01', 1)).toEqual([{ kind: 'income', month: '2027-12', streamId: 'lumen', minor: 22_000_00 }]);
  });

  test('a job counts without the taxes the employer takes', () => {
    const job = bare({ streams: pay(50_000_00), taxes: [{ setup: setup('employee'), streams: 'all', from: '2027-01' }] });
    const { toBank, withheld } = month(job, '2027-01');
    expect(withheld).toBeGreaterThan(0);
    expect(comingUp(job, '2027-01-01', 1)).toEqual([{ kind: 'income', month: '2027-01', streamId: 'job', minor: toBank }]);
    // With two jobs, the taxes can't be split between them.
    const two = { ...job, streams: [...job.streams, { ...job.streams[0]!, id: 'second' }] };
    expect(comingUp(two, '2027-01-01', 1)).toEqual([{ kind: 'income', month: '2027-01', minor: month(two, '2027-01').toBank }]);
  });

  test('nothing without a plan', () => expect(comingUp(bare({}), '2027-01-01', 3)).toEqual([]));
});
