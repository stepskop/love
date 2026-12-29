import { expect, test } from 'vitest';

import { fromDate, toDate } from './dates';

test('a date stays the same day on the way to the phone’s calendar and back', () => {
  for (const date of ['2038-04-08', '2028-02-29', '2027-03-28', '2027-10-31', '2030-01-01', '2030-12-31']) expect(fromDate(toDate(date))).toBe(date);
});
