import { planYear, type IncomeItem, type Stored } from '@love/core';
import { expect, test } from 'vitest';

import { changedOnly, readDraft, toDraft, type Draft } from './draft';
import { describeItem, eachTime, inThousands, toStreams, yearOfItem, yearTotals } from './income';

const YEAR = 2027;
const stored = (id: string, fields: object) => ({ id, streamId: 's', name: id, reachesBank: true, schedule: monthly, ...fields }) as Stored<'income_item'>;
const monthly = { kind: 'repeat', every: 1, from: '2027-01' } as const;
const streamOf = (...items: Stored<'income_item'>[]) => toStreams([{ id: 's', name: 'Northwind', currency: 'CZK' }], items)[0]!;
const base = stored('Base pay', { amount: { kind: 'fixed', minor: 95_000_00 } });
const bonus: IncomeItem = {
  id: 'Bonus',
  name: 'Bonus',
  amount: { kind: 'formula', expression: 'base * 3 * target', values: [{ key: 'target', expression: '12.5%' }] },
  schedule: { kind: 'repeat', every: 3, from: '2026-01', to: '2029-12' },
  reachesBank: true,
};
const draft = (part: Partial<Draft>): Draft => ({ ...toDraft(undefined, YEAR), name: 'Item', ...part });

test('the plan is for this year, and in December for the next one', () => {
  expect(planYear('2027-11-30')).toBe(2027);
  expect(planYear('2027-12-01')).toBe(2028);
});

test('opening and saving an item changes nothing', () => {
  const items: IncomeItem[] = [
    bonus,
    { ...bonus, amount: { kind: 'fixed', minor: -72_369_50 }, schedule: { kind: 'once', month: '2031-03' }, reachesBank: false },
    { ...bonus, schedule: { kind: 'repeat', every: 6, from: '2026-02' } }, // The form can't show this one.
  ];
  for (const item of items) {
    const { fields } = readDraft(toDraft(item, YEAR), item, YEAR);
    expect(changedOnly(fields!, item)).toEqual({});
  }
});

test('only what was changed is saved, whatever the order of its parts', () => {
  const { fields } = readDraft({ ...toDraft(bonus, YEAR), name: ' New name ' }, bonus, YEAR);
  const fromPostgres: IncomeItem = { ...bonus, amount: { kind: 'formula', values: [{ key: 'target', expression: '12.5%' }], expression: 'base * 3 * target' } };
  expect(changedOnly(fields!, fromPostgres)).toEqual({ name: 'New name' });
  expect(changedOnly(fields!, undefined)).toEqual(fields);
});

test('an item that repeats keeps its months until another way to repeat is chosen', () => {
  const read = (repeats: Draft['repeats']) => readDraft({ ...toDraft(bonus, YEAR), repeats }, bonus, YEAR).fields!.schedule;
  expect(read('quarterly')).toBe(bonus.schedule);
  expect(read('monthly')).toEqual(monthly);
  expect(readDraft(draft({ fixed: '1', repeats: 'once', month: '2027-06' }), undefined, YEAR).fields!.schedule).toEqual({ kind: 'once', month: '2027-06' });
});

test('percents can have a comma and a percent sign, and must be numbers', () => {
  const read = (target: string) => readDraft(draft({ kind: 'formula', expression: 'base * target', percents: { target } }), undefined, YEAR);
  for (const text of ['12,5', '12.5', ' 12,5 % ']) expect(read(text).fields!.amount).toMatchObject({ values: [{ key: 'target', expression: '12.5%' }] });
  for (const text of ['', 'ten', '1,2,3', '-5', '5+5']) {
    expect(read(text).fields).toBeUndefined();
    expect(read(text).problems.percents.target).toBe('Enter a percent, such as 10');
  }
});

test('a value that is not a plain percent is not shown as one', () => {
  const item: IncomeItem = { ...bonus, amount: { kind: 'formula', expression: 'target', values: [{ key: 'target', expression: '0.1' }] } };
  expect(toDraft(item, YEAR).percents).toEqual({});
});

test('says what is missing', () => {
  expect(readDraft(draft({ name: ' ' }), undefined, YEAR).problems).toMatchObject({ name: 'Enter a name', fixed: expect.stringContaining('Enter the amount') });
  expect(readDraft(draft({ kind: 'formula' }), undefined, YEAR).problems.expression).toContain('Enter a formula');
});

test('a wrong formula shows as a problem, and there is no total without it', () => {
  const stream = streamOf(base, stored('Wrong', { amount: { kind: 'formula', expression: 'bse * 2' } }));
  expect(eachTime(stream, stream.items[1]!, YEAR).problem?.message).toContain('Unknown name: bse');
  expect(yearOfItem(stream, stream.items[0]!, YEAR).value).toEqual(Array(12).fill(95_000_00));
  const total = yearTotals([stream], YEAR);
  expect(total.value).toBeUndefined();
  expect(total.problem?.message).toContain('Wrong');
});

test('an item from a newer version is named, not dropped in silence', () => {
  const stream = streamOf(base, stored('Newer', { amount: undefined }), stored('Other', { streamId: 'removed' }));
  expect(stream.items.map(({ name }) => name)).toEqual(['Base pay']);
  expect(stream.unreadable).toEqual([{ id: 'Newer', name: 'Newer' }]);
});

test('each time is the first payment in the year', () => {
  const stream = streamOf(base);
  expect(eachTime(stream, bonus, YEAR).value).toBe(35_625_00);
  expect(eachTime(stream, { ...bonus, schedule: { kind: 'once', month: '2031-03' } }, YEAR).value).toBe(35_625_00);
});

test('describes when an item is paid', () => {
  const when = (schedule: IncomeItem['schedule']) => describeItem({ ...bonus, amount: { kind: 'fixed', minor: 1 }, schedule }, YEAR);
  expect(when(monthly)).toBe('Every month');
  expect(when({ ...monthly, from: '2027-03', to: '2027-08' })).toBe('Mar to Aug');
  expect(when({ kind: 'repeat', every: 3, from: '2026-01' })).toBe('Jan, Apr, Jul, Oct');
  expect(when({ ...monthly, from: '2028-01' })).toBe('Not in 2027');
  expect(when({ kind: 'once', month: '2027-03' })).toBe('Once, in March');
  expect(when({ kind: 'once', month: '2028-03' })).toBe('Once, in March 2028');
});

test('thousands have one decimal at most', () => {
  expect([28_500_00, -15_000_00, 95_000_00, 12_00].map(inThousands)).toEqual(['28.5', '−15', '95', '0']);
});
