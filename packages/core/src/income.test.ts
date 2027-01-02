import { describe, expect, test } from 'vitest';

import { incomePayments, incomeYear, monthsBetween, oneTimeIncome, regularIncome, timesAYear, type IncomeStream, type Postponement } from './index';
import { addMonths, dayIn, happensIn } from './index';
import { sample } from './sample';

test('months', () => {
  expect(monthsBetween('2027-11', '2028-02')).toEqual(['2027-11', '2027-12', '2028-01', '2028-02']);
  expect(monthsBetween('2027-02', '2027-01')).toEqual([]);
  expect(addMonths('2027-01', -1)).toBe('2026-12');
  expect(dayIn('2027-02', 31)).toBe('2027-02-28');
  expect(dayIn('2028-02', 31)).toBe('2028-02-29');
  expect(() => addMonths('2027-13', 1)).toThrow('Not a month');
});

test('schedules', () => {
  const when = (schedule: Parameters<typeof happensIn>[0]) => monthsBetween('2026-11', '2028-03').filter((month) => happensIn(schedule, month));
  expect(when({ kind: 'repeat', every: 3, from: '2027-02', to: '2027-08' })).toEqual(['2027-02', '2027-05', '2027-08']);
  expect(when({ kind: 'repeat', every: 12, from: '2026-12' })).toEqual(['2026-12', '2027-12']);
  expect(when({ kind: 'once', month: '2027-06' })).toEqual(['2027-06']);
  expect(when({ kind: 'months', months: [12, 4], from: '2026-12', to: '2027-11' })).toEqual(['2026-12', '2027-04']);
  expect(when({ kind: 'months', months: [1], from: '2027-02' })).toEqual(['2028-01']);
});

describe('income', () => {
  const { streams, postponements } = sample();
  const paid = (moves: Postponement[], month: string, itemId?: string) =>
    incomePayments(streams, moves, '2027-01', '2027-12')
      .filter((payment) => payment.paidIn === month && (!itemId || payment.itemId === itemId))
      .reduce((sum, payment) => sum + payment.amount.minor, 0);
  const year = (moves: Postponement[]) => monthsBetween('2027-01', '2027-12').map((month) => paid(moves, month) / 100);

  test('the sample year, before and after postponing', () => {
    expect(year([])).toEqual([153500, 125000, 110000, 153500, 125000, 140000, 153500, 125000, 125000, 153500, 125000, 125000]);
    expect(year(postponements)).toEqual([153500, 125000, 110000, 153500, 125000, 140000, 153500, 125000, 125000, 125000, 125000, 22000]);
    expect(paid(postponements, '2028-01')).toBe(131_500_00);
  });

  test('a part of a payment, more parts, and more than there is', () => {
    const move = (part: 'all' | number, to: string) => ({ itemId: 'bonus', month: '2027-10', part, to });
    const parts = [move(10_000_00, '2027-11'), move(5_000_00, '2027-12')];
    expect(['2027-10', '2027-11', '2027-12'].map((month) => paid(parts, month, 'bonus'))).toEqual([13_500_00, 10_000_00, 5_000_00]);
    const tooMuch = [move(20_000_00, '2027-11'), move(20_000_00, '2027-12')];
    expect(['2027-10', '2027-11', '2027-12'].map((month) => paid(tooMuch, month, 'bonus'))).toEqual([0, 20_000_00, 8_500_00]);
    expect(() => paid([move('all', '2027-10')], '2027-10')).toThrow('later month');
  });

  test('a deduction keeps its sign when postponed', () => {
    const moves = [{ itemId: 'unpaid', month: '2027-03', part: 5_000_00, to: '2027-04' }];
    expect(paid(moves, '2027-03', 'unpaid')).toBe(-10_000_00);
    expect(paid(moves, '2027-04', 'unpaid')).toBe(-5_000_00);
  });

  test('a raise applies from its month on, and the months before stay as they were', () => {
    const { streams: raised } = sample();
    // The order in which the changes are saved doesn't matter.
    raised[0]!.items[0]!.amount = { minor: 95_000_00, changes: [{ from: '2027-10', minor: 110_000_00 }, { from: '2027-07', minor: 105_000_00 }] };
    // A bonus is paid in January, April, July and October. This one is lower once.
    raised[0]!.items[1]!.amount = { minor: 28_500_00, changes: [{ from: '2027-04', minor: 22_800_00 }, { from: '2027-06', minor: 31_500_00 }] };
    const amounts = (id: string) =>
      incomePayments(raised, [], '2027-01', '2027-12')
        .filter((payment) => payment.itemId === id)
        .map((payment) => payment.amount.minor / 100);
    expect(amounts('base')).toEqual([...Array(6).fill(95_000), ...Array(3).fill(105_000), ...Array(3).fill(110_000)]);
    expect(amounts('bonus')).toEqual([28_500, 22_800, 31_500, 31_500]);
  });

  test('money can arrive in a later month than its invoice', () => {
    const { streams: late } = sample();
    late[0]!.paidAfter = 1;
    late[0]!.items = [
      { ...late[0]!.items[0]!, amount: { minor: 95_000_00, changes: [{ from: '2027-07', minor: 105_000_00 }] }, schedule: { kind: 'repeat', every: 1, from: '2026-12' } },
      { ...late[0]!.items[1]!, schedule: { kind: 'months', months: [4, 7, 10, 12], from: '2027-01' } },
    ];
    const show = (moves: Postponement[], id: string) =>
      incomePayments(late, moves, '2027-01', '2028-01')
        .filter((payment) => payment.itemId === id)
        .map(({ invoicedIn, plannedFor, paidIn, amount }) => [invoicedIn, plannedFor, paidIn, amount.minor / 100]);
    expect(show([], 'base').slice(0, 2)).toEqual([['2026-12', '2027-01', '2027-01', 95_000], ['2027-01', '2027-02', '2027-02', 95_000]]);
    // The raise is on the invoice for July.
    expect(show([], 'base')[6]).toEqual(['2027-06', '2027-07', '2027-07', 95_000]);
    expect(show([], 'base')[7]).toEqual(['2027-07', '2027-08', '2027-08', 105_000]);
    expect(show([], 'bonus').map(([, planned]) => planned)).toEqual(['2027-05', '2027-08', '2027-11', '2028-01']);
    // Postponing is about an invoice. Moving it to before it is paid anyway changes nothing.
    expect(show([{ itemId: 'bonus', month: '2027-10', part: 'all', to: '2028-02' }], 'bonus')[2]).toEqual(['2027-10', '2027-11', '2028-02', 28_500]);
    late[0]!.paidAfter = 2;
    expect(show([{ itemId: 'bonus', month: '2027-07', part: 'all', to: '2027-08' }], 'bonus')).toEqual(show([], 'bonus'));
  });

  test('a change to zero pauses an item', () => {
    const { streams: paused } = sample();
    paused[0]!.items[0]!.amount = { minor: 1_00, changes: [{ from: '2027-03', minor: 0 }, { from: '2027-05', minor: 2_00 }] };
    const months = incomePayments(paused, [], '2027-01', '2027-06').filter((payment) => payment.itemId === 'base');
    expect(months.map((payment) => payment.paidIn)).toEqual(['2027-01', '2027-02', '2027-05', '2027-06']);
  });
});

test('how many times a year something happens, as it is planned in a month', () => {
  const times = (schedule: Parameters<typeof timesAYear>[0]) => timesAYear(schedule, '2027-06');
  expect(times({ kind: 'repeat', every: 1, from: '2027-01' })).toBe(12);
  expect(times({ kind: 'repeat', every: 3, from: '2027-08' })).toBe(4);
  expect(times({ kind: 'repeat', every: 3, from: '2027-09' })).toBe(0);
  expect(times({ kind: 'repeat', every: 1, from: '2027-01', to: '2027-05' })).toBe(0);
  expect(times({ kind: 'months', months: [4, 12, 12], from: '2027-01' })).toBe(2);
  expect(times({ kind: 'once', month: '2027-06' })).toBe(0);
});

describe('a year of income', () => {
  const { streams, postponements } = sample();
  const in2027 = incomeYear(streams, postponements, 2027);
  const in2028 = incomeYear(streams, postponements, 2028);

  test('the sample year, with what was postponed in its new month', () => {
    expect(in2027).toMatchObject({ toBank: 1_394_500_00, invoiced: 1_614_000_00, invoiceOnly: 96_000_00, otherYear: -123_500_00 });
    expect([...in2027.streams]).toEqual([['northwind', 1_130_500_00], ['lumen', 264_000_00]]);
    const at = (month: string) => [...in2027.months, ...in2028.months].find((one) => one.month === month);
    expect(at('2027-03')).toEqual({ month: '2027-03', regular: 117_000_00, oneTime: -15_000_00, postponed: 0 });
    expect(at('2027-06')).toMatchObject({ regular: 117_000_00, oneTime: 15_000_00 });
    expect(at('2027-10')).toMatchObject({ regular: 117_000_00, postponed: 28_500_00 });
    expect(at('2027-12')).toMatchObject({ regular: 22_000_00, postponed: 95_000_00 });
    expect(at('2028-01')).toMatchObject({ regular: 269_000_00, postponed: 0 });
    expect(in2028.otherYear).toBe(123_500_00);
  });

  test('money that arrives later, and something postponed for more than a year', () => {
    const late: IncomeStream = {
      id: 'late',
      name: 'Late',
      currency: 'CZK',
      paidAfter: 2,
      items: [{ id: 'gig', name: 'Gig', amount: { minor: 100 }, schedule: { kind: 'once', month: '2026-11' }, reachesBank: true }],
    };
    expect(incomeYear([late], [], 2026)).toMatchObject({ toBank: 0, invoiced: 100, otherYear: -100 });
    expect(incomeYear([late], [], 2027).months[0]).toMatchObject({ oneTime: 100 });
    const moved = [{ itemId: 'gig', month: '2026-11', part: 40, to: '2029-05' }];
    expect(incomeYear([late], moved, 2027).months[0]).toMatchObject({ oneTime: 60, postponed: 40 });
    expect(incomeYear([late], moved, 2029)).toMatchObject({ toBank: 40, invoiced: 0, otherYear: 40 });
    expect(oneTimeIncome([late], moved, '2029-05')).toMatchObject([{ itemId: 'gig', invoicedIn: '2026-11', amount: { minor: 40 } }]);
    expect(oneTimeIncome([late], moved, '2027-02')).toEqual([]);
  });

  test('one-time income of a month, and the regular one on average', () => {
    expect(oneTimeIncome(streams, [], '2027-06').map(({ itemId }) => itemId)).toEqual(['conference']);
    expect(oneTimeIncome(streams, [], '2027-01')).toEqual([]);
    // Without the office rental, and with a third of the quarterly bonus.
    expect(streams.map((stream) => regularIncome(stream, '2027-06'))).toEqual([104_500_00, 22_000_00]);
    // A raise counts once its money arrives.
    const item = { ...streams[1]!.items[0]!, amount: { minor: 22_000_00, changes: [{ from: '2027-07', minor: 30_000_00 }] } };
    const next = { ...streams[1]!, paidAfter: 1, items: [item] };
    expect([regularIncome(next, '2027-07'), regularIncome(next, '2027-08')]).toEqual([22_000_00, 30_000_00]);
  });
});
