import type { Page } from '@playwright/test';

import type { TestServer } from '../server';
import { addItem, addStream, click, expect, fill, open as openIncome, row, saveItem, test } from './fixtures';

// These run in the real current year, so the plan is for this year or, in December, the next one.
const now = new Date();
const year = now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
const PHONE = { width: 390, height: 844 };
const kc = (text: string) => `${text.replaceAll(' ', '\u00a0')}\u00a0Kč`;

async function open(page: Page, server: TestServer) {
  await page.goto(`${server.url}/spending`);
  await page.getByRole('button', { name: 'Add to Home' }).waitFor({ timeout: 15_000 });
}

async function add(page: Page, group: string, name: string, amount: string) {
  await click(page, `Add to ${group}`);
  await saveItem(page, { name, amount });
}

async function addOnce(page: Page, name: string, amount: string, month: string) {
  await click(page, 'Add one-time spending');
  await saveItem(page, { name, amount, month });
}

test('the year from the design adds up', async ({ tab: page, server }) => {
  await open(page, server);
  await expect(page.getByText('Add your income to see what is free to invest or save.')).toBeVisible();
  await add(page, 'Home', 'Rent', '19 500');
  await add(page, 'Home', 'Utilities', '3200');
  await add(page, 'Everyday', 'Groceries', '7500');
  await add(page, 'Everyday', 'Eating out', '4000');
  await add(page, 'Everyday', 'Transport', '1900');
  await add(page, 'Extras', 'Sport', '1600');
  await add(page, 'Extras', 'Subscriptions', '1300');
  await addOnce(page, 'Summer holiday', '35000', `${year}-07`);
  await addOnce(page, 'New laptop', '28000', `${year}-04`);

  for (const text of ['22 700', '13 400', '2 900']) await expect(page.getByText(`${kc(text)} a month`)).toBeVisible();
  await expect(page.getByText(`${kc('63 000')} in ${year}`)).toBeVisible();
  await expect(page.getByText('Planned every month')).toBeVisible();
  await expect(page.getByText(kc('39 000'), { exact: true })).toBeVisible();
  await expect(page.getByText(`${kc('531 000')} in ${year}, with one-time spending`)).toBeVisible();
  for (const [name, percent] of [['Home', 51], ['Everyday', 30], ['Extras', 7], ['One-time', 12]]) {
    await expect(page.getByRole('progressbar', { name: `${name}, share of the year` })).toHaveAttribute('aria-valuenow', String(percent));
    await expect(page.getByText(`${percent}%`, { exact: true })).toBeVisible();
  }
  await expect(row(page, 'New laptop')).toContainText('April');

  // With income, also what is left.
  await openIncome(page, server);
  await addStream(page, 'Northwind');
  await saveItem(page, { name: 'Base pay', amount: '100000' });
  await addItem(page, { name: 'Office rental', amount: '8000', invoiceOnly: true });
  await page.getByRole('link', { name: 'Spending' }).click();
  await expect(page.getByText('Average income before tax').locator('..')).toContainText(kc('100 000')); // The Income screen is still there, but hidden.
  await expect(page.getByText(kc('−5 250'), { exact: true })).toBeVisible();
  await expect(page.getByText(kc('55 750'), { exact: true })).toBeVisible();
  await expect(page.getByText(/before tax. Choose how you are taxed/)).toBeVisible();
});

test('a price can change from a month on, and yearly spending is in its month', async ({ tab: page, server }) => {
  await open(page, server);
  await add(page, 'Home', 'Rent', '20000');
  await row(page, 'Rent').click();
  await click(page, 'Add a change, such as a higher price');
  await fill(page, { 'New amount in Kč': '22000' });
  await page.getByLabel('From').nth(1).selectOption(`${year}-07`);
  await expect(page.getByText(`${year} preview, ${kc('252 000')}`)).toBeVisible();
  await click(page, 'Save');
  await expect(row(page, 'Rent')).toContainText(`Every month, ${kc('22 000')} from Jul`);
  await expect(page.getByText('Planned a month, on average')).toBeVisible();
  await expect(page.getByText(kc('21 000'), { exact: true })).toBeVisible();

  await click(page, 'Add to Home');
  await fill(page, { Name: 'Insurance', 'Amount in Kč': '-6000' });
  await click(page, 'Yearly');
  await page.getByLabel('From').selectOption(`${year}-03`);
  await expect(page.getByText('Every March.')).toBeVisible();
  await click(page, 'Save');
  await expect(page.getByText('Enter it without a minus')).toBeVisible();
  await fill(page, { 'Amount in Kč': '6000' });
  await page.getByLabel('Group').selectOption('Extras');
  await click(page, 'Save');
  await expect(row(page, 'Insurance')).toContainText('Every March');
  await expect(page.getByText(`${kc('500')} a month`)).toBeVisible();

  await page.reload();
  await row(page, 'Insurance').click();
  await expect(page.getByLabel('Group')).toHaveValue('Extras');
  await expect(page.getByLabel('Amount in Kč')).toHaveValue('6\u00a0000');
});

test('the form opens in the list, and unsaved changes stay', async ({ tab: page, server }) => {
  await open(page, server);
  await add(page, 'Home', 'Rent', '20000');
  await addOnce(page, 'New laptop', '28000', `${year}-04`);
  await row(page, 'Rent').click();
  await fill(page, { 'Amount in Kč': '21000' });
  await row(page, 'New laptop').click();
  await expect(page.getByRole('alert')).toHaveText('Save or cancel your changes first.');
  await click(page, 'Cancel');
  await expect(page.getByLabel('Amount in Kč')).toBeHidden();
  await expect(row(page, 'Rent')).toContainText(kc('20 000'));

  await row(page, 'New laptop').click();
  await expect(page.getByLabel('Month', { exact: true })).toHaveValue(`${year}-04`);
  await row(page, 'New laptop').click(); // Closes it again.
  await expect(page.getByLabel('Month', { exact: true })).toBeHidden();
  await row(page, 'New laptop').click();
  await click(page, 'Remove');
  await expect(row(page, 'New laptop')).toHaveCount(0);
  await click(page, 'Undo');
  await expect(row(page, 'New laptop')).toBeVisible();
});

test('one-time spending of earlier years is folded', async ({ tab: page, server }) => {
  await open(page, server);
  await click(page, 'Add one-time spending');
  await fill(page, { Name: 'Old bike', 'Amount in Kč': '9000' });
  await page.getByLabel('Month', { exact: true }).selectOption(`${year - 1}-05`);
  await click(page, 'Save');
  await click(page, `Show ended before ${year} (1)`);
  await expect(row(page, 'Old bike')).toContainText(`May ${year - 1}`);
  await expect(page.getByText(`${kc('0')} in ${year}`).first()).toBeVisible();
});

test('on a phone the form is its own screen', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await open(page, server);
  await add(page, 'Everyday', 'Groceries', '7500');
  await expect(page).toHaveURL(`${server.url}/spending`);
  await expect(page.getByText('100% of spending')).toBeVisible();

  await row(page, 'Groceries').click();
  await expect(page.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to Home' })).toBeHidden();
  await fill(page, { 'Amount in Kč': '8000' });
  await click(page, 'Back to Spending');
  await expect(page.getByRole('alert')).toHaveText('Save or cancel your changes first.');
  await click(page, 'Save');
  await expect(row(page, 'Groceries')).toContainText(kc('8 000'));

  await row(page, 'Groceries').click();
  await expect(page.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  await page.reload();
  await click(page, 'Back to Spending');
  await expect(row(page, 'Groceries')).toBeVisible();
});

test('without a connection the form stays, and saving works once the server is back', async ({ tab: page, server }) => {
  await open(page, server);
  await click(page, 'Add to Home');
  await fill(page, { Name: 'Rent', 'Amount in Kč': '20000' });
  await server.stop();
  await click(page, 'Save');
  await expect(page.getByText('This was not saved. There is no connection to the server.')).toBeVisible();
  await server.start();
  await click(page, 'Save');
  await expect(row(page, 'Rent')).toHaveCount(1);
});
