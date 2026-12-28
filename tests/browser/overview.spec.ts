import type { Page } from '@playwright/test';

import type { TestServer } from '../server';
import { answer, click, expect, fill, sampleYear, seed, test } from './fixtures';

// These run in the real current year, so the plan is for this year or, in December, the next one.
const now = new Date();
const year = now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
const kc = (text: string) => `${text.replaceAll(' ', '\u00a0')}\u00a0Kč`;

async function open(page: Page, server: TestServer) {
  await seed(server, sampleYear(year));
  await page.goto(server.url);
  await expect(page.getByText('Free money at the end of')).toBeVisible({ timeout: 15_000 });
}
const column = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}, free money`) });
/** A line of where the money goes. */
const line = (page: Page, name: string) => page.getByText(name, { exact: true }).last().locator('..');

test('free money, and where a month and a year go', async ({ tab: page, server }) => {
  await open(page, server);
  await column(page, 'December').click();
  await expect(page.getByText('Free money at the end of December')).toBeVisible();
  await expect(column(page, 'December')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(kc('747 568'))).toBeVisible();
  await expect(line(page, 'Reaches your bank')).toContainText(kc('22 000'));
  await expect(page.getByText('Taken from free money').locator('..')).toContainText(kc('−26 661'));
  await expect(page.getByText(`Postponed to January ${year + 1}`)).toBeVisible();

  // All columns fit on a wide screen.
  const box = (await column(page, 'December').boundingBox())!;
  const card = (await page.getByText('Where December goes').boundingBox())!;
  expect(box.x + box.width).toBeLessThan(card.x);

  await column(page, 'January').click();
  await expect(line(page, 'Invoiced')).toContainText(kc('153 500'));
  await expect(line(page, 'On the invoice only')).toContainText(kc('−8 000'));
  await expect(page.getByText('Added to free money').locator('..')).toContainText(kc('96 839'));

  await click(page, '3 years');
  await expect(page.getByText(`Free money at the end of ${year}`)).toBeVisible();
  await expect(page.getByText('It is a projection')).toBeVisible();
  await expect(line(page, 'Taxes')).toContainText(kc('−115 932'));
  await expect(column(page, String(year + 2))).toBeVisible();

  await click(page, 'Custom');
  await page.getByLabel('From').selectOption(`${year + 1}-02`);
  await page.getByLabel('To').selectOption(`${year + 1}-04`);
  await expect(page.getByText(`Free money at the end of February ${year + 1}`)).toBeVisible();
  await expect(page.getByRole('button', { name: /, free money/ })).toHaveCount(3);
});

test('the cards say what is left to the limit and what comes next', async ({ tab: page, server }) => {
  await open(page, server);
  await expect(page.getByText(`${kc('17 500')} left`)).toBeVisible();
  await expect(page.getByText(`with ${kc('131 500')} postponed`)).toBeVisible();
  const coming = page.getByRole('heading', { name: 'Coming up' }).locator('..');
  // During the year, the first one can be a tax or the income of a month.
  await expect(coming.getByText(/^(In|Due) /)).toHaveCount(3);
  await expect(coming).toContainText('Lumen Studio');
  await click(page, 'Review postponed income');
  await expect(page.getByRole('heading', { name: 'Postpone income' })).toBeVisible();
});

test('one-time spending is added, changed and removed in its month', async ({ tab: page, server }) => {
  await open(page, server);
  await column(page, 'March').click();
  await click(page, 'Add one-time spending');
  await expect(page.getByLabel('Month', { exact: true })).toHaveValue(`${year}-03`);
  await fill(page, { Name: 'Car', 'Amount in Kč': '300 000' });

  // Another month would lose what is typed.
  await column(page, 'May').click();
  await answer(page, 'Keep editing');
  await click(page, 'Save');
  await expect(page.getByText('Your free money runs out in March.')).toBeVisible();
  await expect(line(page, 'One-time spending').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Car / })).toContainText(kc('300 000'));

  await page.getByRole('button', { name: /^Car / }).click();
  await fill(page, { 'Amount in Kč': '1 000' });
  await click(page, 'Save');
  await expect(page.getByText('Your free money runs out')).toBeHidden();
  await page.getByRole('button', { name: /^Car / }).click();
  await click(page, 'Remove');
  await expect(page.getByText('Car was removed.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Car / })).toBeHidden();
  await click(page, 'Undo');
  await expect(page.getByRole('button', { name: /^Car / })).toContainText(kc('1 000'));
});

test('free money starts from what you have', async ({ tab: page, server }) => {
  await open(page, server);
  await column(page, 'January').click();
  await click(page, 'Change what you start with');
  await fill(page, { 'What you have in Kč': 'a lot' });
  await click(page, 'Save');
  await expect(page.getByText('Enter a number, such as')).toBeVisible();
  await fill(page, { 'What you have in Kč': '50 000' });
  await click(page, 'Save');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await expect(page.getByText(`It starts from ${kc('50 000')} on 1 January ${year}.`)).toBeVisible();
  await expect(column(page, 'January')).toHaveAccessibleName(`January, free money ${kc('146 839')}`);
  // The taxes in use are saved in the same place, and stay.
  await expect(page.getByText(`${kc('17 500')} left`)).toBeVisible();

  await page.reload();
  await expect(page.getByText(`It starts from ${kc('50 000')} on 1 January ${year}.`)).toBeVisible();
});

test('without any data it says what to do', async ({ tab: page, server }) => {
  await page.goto(server.url);
  await expect(page.getByRole('heading', { name: 'How much free money will you have?' })).toBeVisible();
  await click(page, 'Add income');
  await expect(page.getByRole('heading', { name: 'Income streams' })).toBeVisible();
});

test('on a phone the months are changed with arrows, and everything fits', async ({ tab: page, server }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, server);
  await column(page, 'January').click();
  await expect(page.getByRole('button', { name: 'Nothing before' })).toBeDisabled();
  await page.getByRole('button', { name: 'February', exact: true }).click();
  await expect(page.getByText('Free money at the end of February')).toBeVisible();
  // All twelve months fit without scrolling to the side.
  const box = (await column(page, 'December').boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(390 - 16);
  await click(page, 'Add one-time spending');
  await expect(page.getByLabel('Month', { exact: true })).toHaveValue(`${year}-02`);
});
