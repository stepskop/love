import type { Page } from '@playwright/test';

import type { TestServer } from '../server';
import { addItem, addStream, answer, click, expect, fill, open as openIncome, row, sampleYear, saveItem, scrollUp, seed, test } from './fixtures';

// These run in the real current year, so the plan is for this year or, in December, the next one.
const now = new Date();
const year = now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
const PHONE = { width: 390, height: 844 };
const kc = (text: string) => `${text.replaceAll(' ', '\u00a0')}\u00a0Kč`;

/** A column of the chart. */
const month = (page: Page, name: string) => page.getByRole('group', { name: 'Months of' }).getByRole('button', { name: new RegExp(`^${name}`) });

async function open(page: Page, server: TestServer) {
  await page.goto(`${server.url}/expenses`);
  await page.getByRole('button', { name: 'Add to Home' }).waitFor({ timeout: 15_000 });
}

async function add(page: Page, group: string, name: string, amount: string) {
  await click(page, `Add to ${group}`);
  await saveItem(page, { name, amount });
}

async function addOnce(page: Page, name: string, amount: string, month: string) {
  await click(page, 'Add one-time expense');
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

  // The sums of the groups, and of the plan, which the navigation has too.
  for (const text of ['22 700', '13 400', '2 900']) await expect(page.getByText(kc(text), { exact: true })).toBeVisible();
  await expect(page.getByText('A month on average', { exact: true }).locator('..')).toContainText(kc('39 000'));
  for (const [name, percent] of [['Home', 51], ['Everyday', 30], ['Extras', 7], ['One-time', 12]]) {
    await expect(page.getByRole('progressbar', { name: `${name}, share of the year` })).toHaveAttribute('aria-valuenow', String(percent));
    await expect(page.getByText(`${percent}%`, { exact: true })).toBeVisible();
  }

  // Saving moved the chart to the month of the last one.
  await expect(page.getByRole('heading', { name: `April ${year}` })).toBeVisible();
  await expect(page.getByText(kc('67 000'), { exact: true })).toBeVisible();
  await expect(page.getByText(`One-time, ${kc('28 000')}`)).toBeVisible();
  await expect(row(page, 'New laptop')).toContainText('Once');
  await month(page, `July ${year}`).click();
  await expect(page.getByText('One-time in July')).toBeVisible();
  await expect(row(page, 'Summer holiday')).toBeVisible();
  await expect(row(page, 'New laptop')).toHaveCount(0);

  // With income, also what is left.
  await openIncome(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Base pay', amount: '100000' });
  await addItem(page, { name: 'Office rental', amount: '8000', invoiceOnly: true });
  await scrollUp(page);
  await page.getByRole('link', { name: 'Expenses' }).click();
  await expect(page.getByText(kc('55 750'), { exact: true })).toBeVisible();
  await expect(page.getByText(/No taxes are taken off/)).toBeVisible();
});

test('a price can change from a month on, and yearly expenses are in their month', async ({ tab: page, server }) => {
  await open(page, server);
  await add(page, 'Home', 'Rent', '20000');
  await row(page, 'Rent').click();
  await click(page, 'Add a change, such as a higher price');
  await fill(page, { 'New amount in Kč': '22000' });
  await page.getByLabel('From').nth(1).selectOption(`${year + 1}-07`);
  await expect(page.getByText(`${year} preview, ${kc('240 000')}`)).toBeVisible();
  await click(page, 'Save');
  await expect(row(page, 'Rent')).toContainText(`${kc('22 000')} from July ${year + 1}`);

  await click(page, 'Add to Home');
  await fill(page, { Name: 'Insurance', 'Amount in Kč': '-6000' });
  await click(page, 'Yearly');
  await page.getByLabel('From').selectOption(`${year}-12`);
  await expect(page.getByText('Every December.')).toBeVisible();
  await click(page, 'Save');
  await expect(page.getByText('Enter it without a minus')).toBeVisible();
  await fill(page, { 'Amount in Kč': '6000' });
  await page.getByLabel('Group').selectOption('Extras');
  await click(page, 'Save');
  await expect(row(page, 'Insurance')).toContainText('Every December');
  // The plan has a twelfth of it in every month, and the chart has all of it in December.
  await expect(page.getByText(kc('20 500'), { exact: true })).toHaveCount(2);
  await month(page, `December ${year}`).click();
  await expect(page.getByText(kc('26 000'), { exact: true })).toBeVisible();

  // Another year has its own prices.
  await click(page, 'Next year');
  await expect(page.getByText(kc('28 000'), { exact: true })).toBeVisible();
  await expect(page.getByText(kc('22 500'), { exact: true })).toHaveCount(1);

  // The browser changes the address a moment after the form closed, and the form would open again from it.
  await expect(page).toHaveURL(/\/expenses$/);
  await page.reload();
  await row(page, 'Insurance').click();
  await expect(page.getByLabel('Group')).toHaveValue('Extras');
  await expect(page.getByLabel('Amount in Kč')).toHaveValue('6\u00a0000');
});

test('a one-time expense can repeat until a month, and becomes regular only when its category changes', async ({ tab: page, server }) => {
  await open(page, server);
  await month(page, `March ${year}`).click();
  await click(page, 'Add one-time expense');
  await expect(page.getByLabel('Month', { exact: true })).toHaveValue(`${year}-03`);
  await fill(page, { Name: 'Sofa', 'Amount in Kč': '5000' });
  await click(page, 'Monthly');
  await expect(page.getByLabel('From')).toHaveValue(`${year}-03`);
  await expect(page.getByLabel('To', { exact: true })).toHaveValue(`${year}-05`);
  await expect(page.getByLabel('Group')).toHaveCount(0);
  await click(page, 'Save');
  await expect(row(page, 'Sofa')).toContainText('March to May');
  await expect(month(page, `May ${year}`)).toHaveAccessibleName(new RegExp(`one-time ${kc('5 000')}`));
  await expect(page.getByRole('progressbar', { name: 'One-time, share of the year' })).toHaveAttribute('aria-valuenow', '100');

  // The browser changes the address a moment after the form closed.
  await expect(page).toHaveURL(/\/expenses$/);
  await page.reload();
  await month(page, `April ${year}`).click();
  await row(page, 'Sofa').click();
  await expect(page.getByRole('button', { name: 'One-time', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await click(page, 'Regular');
  await expect(page.getByText('Goes on without an end')).toBeVisible();
  await page.getByLabel('Group').selectOption('Home');
  await click(page, 'Set an end, such as when you cancel it');
  await page.getByLabel('To', { exact: true }).selectOption(`${year}-08`);
  await click(page, 'Save');
  await expect(page.getByText('No one-time expenses')).toBeVisible();
  await expect(row(page, 'Sofa')).toContainText(`Until August ${year}`);

  // After its end it is out of the plan, and still in the months before.
  await month(page, `September ${year}`).click();
  await expect(row(page, 'Sofa')).toHaveCount(0);
  await month(page, `August ${year}`).click();
  await expect(row(page, 'Sofa')).toBeVisible();
});

test('a form asks about unsaved changes', async ({ tab: page, server }) => {
  await open(page, server);
  await add(page, 'Home', 'Rent', '20000');
  await addOnce(page, 'New laptop', '28000', `${year}-04`);
  await row(page, 'Rent').click();
  await fill(page, { 'Amount in Kč': '21000' });
  await click(page, 'Close');
  await answer(page, 'Discard changes');
  await expect(row(page, 'Rent')).toContainText(kc('20 000'));
  await row(page, 'New laptop').click();

  await expect(page.getByLabel('Month', { exact: true })).toHaveValue(`${year}-04`);
  await click(page, 'Close');
  await expect(page.getByLabel('Month', { exact: true })).toBeHidden();
  await row(page, 'New laptop').click();
  await click(page, 'Remove New laptop');
  await expect(row(page, 'New laptop')).toHaveCount(0);
  await click(page, 'Undo');
  await expect(row(page, 'New laptop')).toBeVisible();
});

test('a one-time expense of an earlier year is shown there', async ({ tab: page, server }) => {
  await open(page, server);
  await click(page, 'Add one-time expense');
  await fill(page, { Name: 'Old bike', 'Amount in Kč': '9000' });
  await page.getByLabel('Month', { exact: true }).selectOption(`${year - 1}-05`);
  await click(page, 'Save');
  await expect(page.getByRole('heading', { name: `May ${year - 1}` })).toBeVisible();
  await expect(row(page, 'Old bike')).toContainText('Once');
  await click(page, 'Next year');
  await expect(page.getByRole('heading', { name: `May ${year}` })).toBeVisible();
  await expect(page.getByText('No one-time expenses')).toBeVisible();
});

test('on a phone the name of the month opens the years', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await open(page, server);
  await month(page, `May ${year}`).click();
  await expect(page.getByRole('button', { name: 'Next year' })).toHaveCount(0);
  const years = page.getByLabel('Year', { exact: true });
  expect((await years.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await years.selectOption(String(year + 3));
  await expect(page.getByRole('heading', { name: `May ${year + 3}` })).toBeVisible();
  await expect(page.getByText(`Share of ${year + 3}`)).toBeVisible();
});

test('nothing moves when the month changes', async ({ tab: page, server }) => {
  await seed(server, sampleYear(year));
  for (const size of [{ width: 1280, height: 1000 }, PHONE]) {
    await page.setViewportSize(size);
    await open(page, server);
    const places = () => Promise.all([page.getByText('Add one-time expense'), page.getByRole('heading', { name: 'Plan', exact: true }), page.getByText('Share of')].map(async (part) => (await part.boundingBox())!.y));
    await month(page, `January ${year}`).click();
    await expect(page.getByText('No one-time expenses')).toBeVisible();
    const before = await places();
    await month(page, `July ${year}`).click();
    await expect(row(page, 'Summer holiday')).toBeVisible();
    expect(await places()).toEqual(before);
  }
});

test('on a phone the form is over the list, also after a reload', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await open(page, server);
  await add(page, 'Everyday', 'Groceries', '7500');
  await expect(page).toHaveURL(`${server.url}/expenses`);
  await expect(page.getByText('100%', { exact: true })).toBeVisible();

  await row(page, 'Groceries').click();
  await expect(page.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  await fill(page, { 'Amount in Kč': '8000' });
  await click(page, 'Back to Expenses');
  await answer(page, 'Save');
  await expect(row(page, 'Groceries')).toContainText(kc('8 000'));

  await row(page, 'Groceries').click();
  await expect(page.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  await page.reload();
  await click(page, 'Back to Expenses');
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
