import type { Portfolio } from '@love/connections';
import { formatMoney, type IsoDate, type Money } from '@love/core';

import { inWhole } from '../investments/investments';
import { CURRENCY, shortName, whole } from '../items/items';
import { stepsOf } from '../overview/firstStart';
import { chosenPeriod, overviewOf, spanOf } from '../overview/overview';
import { attempt, yearOfSpending, type PlanData } from '../plan/plan';
import { isTaxed, nextPayments } from '../taxes/taxes';

/** What the navigation says about the screens. A number is missing when there is nothing to count yet. */
export interface Numbers {
  /** Also missing until it is known what the person has. */
  freeMoney?: Money;
  /** Regular expenses in a month. */
  spending?: Money;
  /** In the currency of the account while there is no exchange rate. */
  portfolio?: Money;
  /** "9 661 Kč due 20 Jan" */
  taxes: string;
}

export const NO_NUMBERS: Numbers = { taxes: 'Your yearly limit and next payments' };

/** The same numbers as the screens show when they are opened. */
export function numbersOf(data: PlanData, year: number, today: IsoDate, portfolio?: Pick<Portfolio, 'value' | 'currency' | 'rate'>): Numbers {
  const { have, earn: hasIncome, spend: hasSpending } = stepsOf(data);
  const now = today.slice(0, 7);
  const { periods } = overviewOf(data, spanOf('year', year, now), year);
  const period = chosenPeriod(periods, undefined, now);
  return {
    ...(period && have && (hasIncome || hasSpending) && { freeMoney: { minor: period.freeMoney, currency: CURRENCY } }),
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
  const { dueOn } = first;
  // Without the year, a payment that is far away would look close.
  const later = dueOn.slice(0, 4) === today.slice(0, 4) ? '' : ` ${dueOn.slice(0, 4)}`;
  return `${formatMoney({ minor, currency: CURRENCY })} due ${Number(dueOn.slice(8))} ${shortName(dueOn.slice(0, 7))}${later}`;
}
