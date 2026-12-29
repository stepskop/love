import type { Invoicing, Portfolio } from '@love/connections';
import { formatMoney, type IsoDate, type Money } from '@love/core';

import { inWhole } from '../investments/investments';
import { filtered, waitingText } from '../invoices/invoices';
import { shortDate } from '../items/dates';
import { CURRENCY, whole } from '../items/items';
import { chosenPeriod, overviewOf, spanOf } from '../overview/overview';
import { attempt, yearOfSpending, type PlanData } from '../plan/plan';
import { isTaxed, nextPayments } from '../taxes/taxes';

/** What the navigation says about the screens. A number is missing when there is nothing to count yet. */
export interface Numbers {
  freeMoney?: Money;
  /** Regular expenses in a month. */
  spending?: Money;
  /** In the currency of the account while there is no exchange rate. */
  portfolio?: Money;
  /** "9 661 Kč due 20 Jan" */
  taxes: string;
  /** "21 000 Kč waiting, 6 000 Kč overdue" */
  invoices: string;
  /** How many invoices are overdue. */
  overdue: number;
}

export const NO_NUMBERS: Numbers = { taxes: 'Your yearly limit and next payments', invoices: 'What is waiting and what is late', overdue: 0 };

/** The part that comes from Fakturoid. */
export const invoiceNumbers = (invoicing: Pick<Invoicing, 'invoices'> | undefined, today: IsoDate): Pick<Numbers, 'invoices' | 'overdue'> =>
  invoicing ? { invoices: waitingText(invoicing.invoices, today), overdue: filtered(invoicing.invoices, 'overdue', today).length } : { invoices: NO_NUMBERS.invoices, overdue: 0 };

/** The same numbers as the screens show when they are opened. */
export function numbersOf(data: PlanData, year: number, today: IsoDate, portfolio?: Pick<Portfolio, 'value' | 'currency' | 'rate'>): Omit<Numbers, 'invoices' | 'overdue'> {
  const hasSpending = data.spending.length > 0;
  const hasIncome = data.streams.some(({ items }) => items.length > 0);
  const now = today.slice(0, 7);
  const { periods } = overviewOf(data, spanOf('year', year, now), year, today);
  const period = chosenPeriod(periods, undefined, now);
  return {
    ...(period && (hasIncome || hasSpending) && { freeMoney: { minor: period.freeMoney, currency: CURRENCY } }),
    ...(hasSpending && { spending: whole(yearOfSpending(data, year).perMonth.regular) }),
    ...(portfolio && { portfolio: portfolio.rate ? inWhole(portfolio.value * portfolio.rate.perUnit, CURRENCY) : inWhole(portfolio.value, portfolio.currency) }),
    taxes: taxesOf(data, today),
  };
}

function taxesOf(data: PlanData, today: IsoDate): string {
  if (!isTaxed(data.uses)) return 'Not set up';
  const { result: payments } = attempt(() => nextPayments(data, today));
  if (!payments) return NO_NUMBERS.taxes;
  const [first] = payments;
  if (!first) return 'Nothing to pay';
  const minor = payments.filter(({ dueOn }) => dueOn === first.dueOn).reduce((sum, { amount }) => sum + amount.minor, 0);
  // Without the year, a payment that is far away would look close.
  return `${formatMoney({ minor, currency: CURRENCY })} due ${shortDate(first.dueOn, Number(today.slice(0, 4)))}`;
}
