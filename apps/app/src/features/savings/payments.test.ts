import type { Savings, SavingsMove } from '@love/core';
import { expect, test } from 'vitest';

import { describePayment, paymentName, paymentsOf, readPayment, toPaymentDraft, whyNotRemoved, type PaymentDraft } from './payments';

const NOW = '2027-04';
const move = (id: string, month: string, crowns: number, fromFreeMoney = true): SavingsMove => ({ id, month, minor: crowns * 100, fromFreeMoney });
const put = move('a', '2027-02', 12_000);
const out = move('b', '2027-03', -2_000);
const interest = move('c', '2027-03', 150, false);
const car: Savings = { id: 'car', name: 'New car', currency: 'CZK', opening: 0, goal: 0, plans: [], moves: [put, out, interest] };
const typing = (payment: SavingsMove, part: Partial<PaymentDraft>) => {
  const { text, problem, edits } = readPayment({ ...toPaymentDraft(payment), ...part }, payment, car, NOW);
  return { edits, said: (problem ?? text).replaceAll('\u00a0', ' ') };
};

test('the list has the newest first, and says what each one was', () => {
  expect(paymentsOf(car).map(({ id }) => id)).toEqual(['c', 'b', 'a']);
  expect([put, out, interest].map(describePayment)).toEqual(['Put in', 'Taken out', 'Set by you, free money stayed as it was']);
  expect([paymentName(put, NOW), paymentName(put, '2028-01')]).toEqual(['Payment in February', 'Payment in February 2027']);
});

test('only what was changed is saved', () => {
  expect(typing(out, {})).toEqual({ edits: [], said: '10 150 Kč saved.' });
  expect(typing(out, { amount: '2 500,50' })).toEqual({ edits: [{ kind: 'savings_move', id: 'b', fields: { minor: -2_500_50 } }], said: 'Free money changes from March on. 9 649,50 Kč saved.' });
  expect(typing(out, { out: false })).toMatchObject({ edits: [{ fields: { minor: 2_000_00 } }], said: 'Free money changes from March on. 14 150 Kč saved.' });
  expect(typing(put, { month: '2026-12', amount: '1 000' }).said).toBe('Then more is taken out in March 2027 than there is.');
  expect(typing(put, { month: '2026-12', amount: '5 000' }).said).toBe('Free money changes from December 2026 on. 3 150 Kč saved.');
});

test('another month changes free money only between the two', () => {
  expect(typing(out, { month: '2027-04' })).toEqual({ edits: [{ kind: 'savings_move', id: 'b', fields: { month: '2027-04' } }], said: 'Free money changes in March. 10 150 Kč saved.' });
  expect(typing(out, { month: '2027-06' }).said).toBe('Free money changes from March to May. 12 150 Kč saved.');
  expect(typing(put, { month: '2027-01' }).said).toBe('Free money changes in January. 10 150 Kč saved.');
});

test('an amount that was set never touches free money', () => expect(typing(interest, { amount: '200' })).toMatchObject({ edits: [{ fields: { minor: 200_00 } }], said: 'Free money stays as it is. 10 200 Kč saved.' }));

test('what can’t be saved', () => {
  expect(typing(put, { amount: '' })).toEqual({ edits: undefined, said: 'Enter an amount above 0' });
  expect(typing(put, { amount: 'x' }).said).toBe('Enter a number, such as 72 369,50');
  expect(typing(put, { month: '2027-04' })).toEqual({ edits: undefined, said: 'Then more is taken out in March 2027 than there is.' });
  expect([put, out, interest].map((payment) => whyNotRemoved(payment, car, NOW))).toEqual(['Then more is taken out in March 2027 than there is.', undefined, undefined]);
});
