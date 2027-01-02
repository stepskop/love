import type { Portfolio } from '@love/connections';
import type { IsoDate, Money } from '@love/core';

import { inWhole } from '../investments/investments';
import { CURRENCY, whole } from '../items/items';
import { stepsOf } from '../overview/firstStart';
import { chosenPeriod, overviewOf, spanOf } from '../overview/overview';
import { yearOfSpending, type PlanData } from '../plan/plan';

/** What the navigation says about the screens. A number is missing when there is nothing to count yet. */
export interface Numbers {
  /** Also missing until it is known what the person has. */
  freeMoney?: Money;
  /** Regular expenses in a month. */
  spending?: Money;
  /** In the currency of the account while there is no exchange rate. */
  portfolio?: Money;
}

export const NO_NUMBERS: Numbers = {};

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
  };
}
