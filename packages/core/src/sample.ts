import type { IncomeItem, Plan, Schedule, SpendingItem, TaxSetup } from './index';
import { taxTemplates } from './index';

/** The example year from the design: `design/screens/desktop-*.png`. Only for tests. */
const monthly: Schedule = { kind: 'repeat', every: 1, from: '2027-01' };
const once = (month: string): Schedule => ({ kind: 'once', month });
const fixed = (whole: number) => ({ kind: 'fixed', minor: whole * 100 }) as const;

const item = (id: string, name: string, whole: number, schedule: Schedule = monthly, reachesBank = true): IncomeItem => ({
  id,
  name,
  amount: fixed(whole),
  schedule,
  reachesBank,
});
const spend = (name: string, group: string, whole: number, schedule: Schedule = monthly): SpendingItem => ({
  id: name,
  name,
  group,
  currency: 'CZK',
  amount: fixed(whole),
  schedule,
});

export const setup = (name: keyof typeof taxTemplates): TaxSetup => {
  const template = taxTemplates[name];
  return { id: name, ...template, rules: [...template.rules] };
};

export const sample = (): Plan => ({
  currency: 'CZK',
  rates: {},
  start: '2027-01',
  startingBalance: 0,
  streams: [
    {
      id: 'northwind',
      name: 'Northwind',
      currency: 'CZK',
      items: [
        item('base', 'Base pay', 95_000),
        {
          ...item('bonus', 'Quarterly bonus', 0, { kind: 'repeat', every: 3, from: '2027-01' }),
          amount: {
            kind: 'formula',
            expression: 'base * 3 * target * performance',
            values: [
              { key: 'target', expression: '10%' },
              { key: 'performance', expression: '100%' },
            ],
          },
        },
        item('rental', 'Office rental', 8_000, monthly, false),
        item('unpaid', 'Unpaid week', -15_000, once('2027-03')),
        item('conference', 'Conference bonus', 15_000, once('2027-06')),
      ],
    },
    { id: 'lumen', name: 'Lumen Studio', currency: 'CZK', items: [item('retainer', 'Retainer', 22_000)] },
  ],
  postponements: [
    { itemId: 'bonus', month: '2027-10', part: 'all', to: '2028-01' },
    { itemId: 'base', month: '2027-12', part: 'all', to: '2028-01' },
    { itemId: 'rental', month: '2027-12', part: 'all', to: '2028-01' },
  ],
  taxes: [{ setup: setup('flat'), streams: 'all', from: '2027-01' }],
  spending: [
    spend('Rent', 'Home', 19_500),
    spend('Utilities', 'Home', 3_200),
    spend('Groceries', 'Everyday', 7_500),
    spend('Eating out', 'Everyday', 4_000),
    spend('Transport', 'Everyday', 1_900),
    spend('Sport', 'Extras', 1_600),
    spend('Subscriptions', 'Extras', 1_300),
    spend('New laptop', 'One-time', 28_000, once('2027-04')),
    spend('Summer holiday', 'One-time', 35_000, once('2027-07')),
  ],
  investing: [{ id: 'auto', name: 'AutoInvest', amount: { minor: 24_470_00, currency: 'CZK' }, schedule: monthly }],
});
