import { planYear, type IncomeItem, type Stored } from '@love/core';
import { expect, test } from 'vitest';

import { addAmount, changedOnly, firstMonth, pastAmounts, readDraft, startMonths, toDraft, type Draft } from './draft';
import { describeItem, firstAmount, inThousands, toStreams, yearOfItem, yearTotals } from './income';

const YEAR = 2027;
const monthly = { kind: 'repeat', every: 1, from: '2027-01' } as const;
const pay: IncomeItem = { id: 'pay', name: 'Base pay', amount: { minor: 95_000_00, changes: [{ from: '2027-07', minor: 105_000_00 }] }, schedule: monthly, reachesBank: true };
const read = (part: Partial<Draft>, item?: IncomeItem) => readDraft({ ...toDraft(item, YEAR), name: 'Item', ...part }, item);
const amounts = (...list: [text: string, from: string][]) => list.map(([text, from]) => ({ text, from }));

test('the plan is for this year, and in December for the next one', () => {
  expect(planYear('2027-11-30')).toBe(2027);
  expect(planYear('2027-12-01')).toBe(2028);
});

test('opening and saving an item changes nothing', () => {
  const items: IncomeItem[] = [
    pay,
    { ...pay, amount: { minor: -72_369_50 }, schedule: { kind: 'once', month: '2031-03' }, reachesBank: false },
    { ...pay, schedule: { kind: 'repeat', every: 3, from: '2026-02', to: '2029-12' } },
    { ...pay, schedule: { kind: 'months', months: [4, 7, 10, 12], from: '2026-12', to: '2029-12' } },
    { ...pay, schedule: { kind: 'repeat', every: 6, from: '2026-02' } }, // The form can't make this one.
  ];
  for (const item of items) expect(changedOnly(readDraft(toDraft(item, YEAR), item).fields!, item)).toEqual({});
});

test('only what was changed is saved, whatever the order of its parts', () => {
  const { fields } = readDraft({ ...toDraft(pay, YEAR), name: ' New name ' }, pay);
  const fromPostgres: IncomeItem = { ...pay, amount: { changes: [{ minor: 105_000_00, from: '2027-07' }], minor: 95_000_00 } };
  expect(changedOnly(fields!, fromPostgres)).toEqual({ name: 'New name' });
  expect(changedOnly(fields!, undefined)).toEqual(fields);
});

test('a raise is one more amount from its month', () => {
  const draft = toDraft({ ...pay, amount: { minor: 95_000_00 } }, YEAR);
  expect(addAmount(draft)).toEqual(amounts(['95\u00a0000', '2027-01'], ['', '2027-02']));
  const { fields } = read({ amounts: amounts(['95000', '2027-01'], ['110000', '2027-10'], ['105000', '2027-07']), to: '2028-06' });
  expect(fields).toMatchObject({
    amount: { minor: 95_000_00, changes: [{ from: '2027-07', minor: 105_000_00 }, { from: '2027-10', minor: 110_000_00 }] },
    schedule: { kind: 'repeat', every: 1, from: '2027-01', to: '2028-06' },
  });
  expect(yearOfItem(fields!, YEAR)).toEqual([...Array(6).fill(95_000_00), ...Array(3).fill(105_000_00), ...Array(3).fill(110_000_00)]);
});

test('custom months start as the quarterly ones, and can be any', () => {
  const quarterly = toDraft({ ...pay, schedule: { kind: 'repeat', every: 3, from: '2027-11' } }, YEAR);
  expect(startMonths(quarterly)).toEqual([2, 5, 8, 11]);
  expect(startMonths({ ...quarterly, months: [6] })).toEqual([6]);
  expect(startMonths(toDraft(undefined, YEAR))).toEqual([]);
  const custom = { repeats: 'custom' as const, amounts: amounts(['1', '2027-01']) };
  expect(read({ ...custom, months: [12, 4] }).fields!.schedule).toEqual({ kind: 'months', months: [4, 12], from: '2027-01' });
  expect(read({ ...custom, months: [] })).toEqual({ problems: { amounts: [{}], months: 'Choose at least one month' } });
});

test('the first invoice', () => {
  const draft = { ...toDraft(pay, YEAR), amounts: amounts(['1', '2027-11']), months: [4, 10], month: '2027-06' };
  const first = (repeats: Draft['repeats']) => firstMonth({ ...draft, repeats });
  expect([first('monthly'), first('once'), first('custom')]).toEqual(['2027-11', '2027-06', '2028-04']);
  expect(firstMonth({ ...draft, repeats: 'custom', months: [] })).toBeUndefined();
});

test('amounts that are over are folded, but not the one that applies now', () => {
  const draft = { ...toDraft(pay, YEAR), amounts: amounts(['1', '2027-01'], ['2', '2027-07'], ['3', '2028-01']) };
  expect(['2026-12', '2027-06', '2027-07', '2027-12', '2030-01'].map((now) => pastAmounts(draft, now))).toEqual([0, 0, 1, 1, 2]);
  expect(pastAmounts({ ...draft, repeats: 'once' }, '2030-01')).toBe(0);
});

test('the year has the invoices for its months, and the money that arrives in them', () => {
  const stream = { id: 's', name: 'Northwind', currency: 'CZK', paidAfter: 1, items: [pay] };
  expect(yearTotals([stream], YEAR)).toEqual({ invoiced: 1_200_000_00, toBank: 1_095_000_00 }); // Nothing in January.
  expect(yearTotals([stream], YEAR + 1)).toEqual({ invoiced: 1_260_000_00, toBank: 1_260_000_00 });
  expect(yearOfItem(pay, YEAR, 1)).toEqual([0, ...Array(6).fill(95_000_00), ...Array(5).fill(105_000_00)]);
});

test('something paid once has one amount and no end', () => {
  const { fields } = read({ repeats: 'once', month: '2027-06', to: '2026-01', amounts: amounts(['1', '2027-01'], ['', '2027-01']) });
  expect(fields).toMatchObject({ amount: { minor: 1_00 }, schedule: { kind: 'once', month: '2027-06' } });
});

test('says what is wrong, next to where it is', () => {
  const problems = (part: Partial<Draft>) => read(part).problems;
  expect(problems({ name: ' ' })).toMatchObject({ name: 'Enter a name', amounts: [{ text: 'Enter a number, such as 72 369,50' }] });
  const wrong = amounts(['1', '2027-03'], ['2', '2027-03'], ['3', '2027-05'], ['x', '2027-05'], ['4', '2027-09']);
  expect(problems({ amounts: wrong, to: '2027-08' })).toEqual({
    amounts: [
      {},
      { from: 'Choose a month after March 2027' },
      {},
      { text: 'Enter a number, such as 72 369,50', from: 'There is already an amount from May 2027' },
      { from: 'Choose a month up to August 2027' },
    ],
  });
  expect(problems({ amounts: amounts(['1', '2027-03']), to: '2027-02' }).to).toBe('Choose a month from March 2027');
});

test('an item from a newer version is named, not dropped in silence', () => {
  const stored = { ...pay, streamId: 's' } as Stored<'income_item'>;
  const items = [stored, { ...stored, id: 'newer', name: 'Newer', amount: undefined }, { ...stored, id: 'other', streamId: 'removed' }];
  const [stream] = toStreams([{ id: 's', name: 'Northwind', currency: 'CZK', paidAfter: undefined }], items);
  expect(stream!.items).toEqual([pay]);
  expect(stream!.unreadable).toEqual([{ id: 'newer', name: 'Newer' }]);
  expect(yearTotals([stream!], YEAR)).toEqual({ invoiced: 1_200_000_00, toBank: 1_200_000_00 });
});

test('the list shows the first amount of the year, and what changes', () => {
  expect([firstAmount(pay, 2027), firstAmount(pay, 2028)]).toEqual([95_000_00, 105_000_00]);
  expect(firstAmount({ ...pay, schedule: { kind: 'once', month: '2031-03' } }, YEAR)).toBe(105_000_00);
  expect(describeItem(pay, 2027)).toBe('Every month, 105\u00a0000\u00a0Kč from Jul');
  expect(describeItem(pay, 2028)).toBe('Every month');
  const bonus: IncomeItem = { ...pay, schedule: { kind: 'repeat', every: 3, from: '2027-01' }, reachesBank: false };
  const changes = [{ from: '2027-04', minor: 1_00 }, { from: '2027-05', minor: 2_00 }, { from: '2027-12', minor: 3_00 }];
  expect(describeItem({ ...bonus, amount: { minor: 95_000_00, changes } }, YEAR)).toBe('Jan, Apr, Jul, Oct, changes in Apr, Jul, invoice only');
});

test('describes when an item is paid', () => {
  const when = (schedule: IncomeItem['schedule']) => describeItem({ ...pay, amount: { minor: 1 }, schedule }, YEAR);
  expect(when(monthly)).toBe('Every month');
  expect(when({ ...monthly, from: '2027-03', to: '2027-08' })).toBe('Mar to Aug');
  expect(when({ kind: 'repeat', every: 3, from: '2026-01' })).toBe('Jan, Apr, Jul, Oct');
  expect(when({ kind: 'months', months: [4, 12], from: '2027-01' })).toBe('Apr, Dec');
  expect(when({ ...monthly, from: '2028-01' })).toBe('Not in 2027');
  expect(when({ kind: 'once', month: '2027-03' })).toBe('Once, in March');
  expect(when({ kind: 'once', month: '2028-03' })).toBe('Once, in March 2028');
});

test('thousands have one decimal at most', () => {
  expect([28_500_00, -15_000_00, 95_000_00, 12_00].map(inThousands)).toEqual(['28.5', '−15', '95', '0']);
});
