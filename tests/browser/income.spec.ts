import type { Locator, Page } from '@playwright/test';

import { addItem, addStream, answer, click, dialog, expect, fill, form, open, pressOutside, row, sampleYear, seed, status, test } from './fixtures';

// These run in the real current year, so the plan is for this year or, in December, the next one.
const now = new Date();
const year = now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
const PHONE = { width: 390, height: 844 };
/** A line of “Who pays you”. */
const line = (page: Page, name: string) => page.getByText(name, { exact: true }).locator('..');
/** A month of the chart. */
const bar = (page: Page, month: string) => page.getByRole('button', { name: new RegExp(`^${month} ${year}`) });
const kc = (text: string) => `${text.replaceAll(' ', '\u00a0')}\u00a0Kč`;

test('the year from the design adds up', async ({ tab: page, server }) => {
  await open(page, server);
  await expect(page.getByText('Who pays you?')).toBeVisible();
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Base pay', amount: '95 000' });
  await addItem(page, { name: 'Quarterly bonus', amount: '28500', repeats: 'Quarterly' });
  await addItem(page, { name: 'Office rental', amount: '8000', invoiceOnly: true });
  await addItem(page, { name: 'Unpaid week', amount: '-15000', repeats: 'Once', month: `${year}-03` });
  await addItem(page, { name: 'Conference bonus', amount: '15000', repeats: 'Once', month: `${year}-06` });

  await expect(row(page, 'Quarterly bonus')).toContainText(kc('28 500'));
  await expect(row(page, 'Quarterly bonus')).toContainText('Jan, Apr, Jul, Oct');
  await expect(row(page, 'Office rental')).toContainText('Invoice only');
  await expect(row(page, 'Conference bonus')).toContainText('Northwind');
  // One-time pay is only in its month.
  await expect(row(page, 'Unpaid week')).toHaveCount(0);
  await bar(page, 'March').click();
  await expect(row(page, 'Unpaid week')).toContainText(kc('−15 000'));
  await expect(row(page, 'Conference bonus')).toHaveCount(0);

  await click(page, 'New income');
  await fill(page, { Name: 'Lumen Studio' });
  await click(page, 'Save');
  await expect(page.getByRole('heading', { name: 'Lumen Studio' })).toBeVisible();
  await addItem(page, { name: 'Retainer', amount: '22000' });
  await expect(line(page, 'Invoiced')).toContainText(kc('1 614 000'));
  await expect(line(page, 'In the bank')).toContainText(kc('1 518 000'));
  await expect(line(page, 'Paid in a different year')).toContainText(kc('0'));
  await expect(page.getByText('A month on average').locator('..')).toContainText(kc('126 500'));

  // The address says what is open, so all of it is there after a reload.
  await row(page, 'Quarterly bonus').click();
  await expect(page.getByText(`${year} preview, ${kc('114 000')}`)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Amount in Kč')).toHaveValue('28\u00a0500');
  await expect(line(page, 'In the bank')).toContainText(kc('1 518 000'));
});

test('an item can be changed, removed and brought back', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Base pay', amount: '95000' });
  await row(page, 'Base pay').click();
  await expect(form(page, 'Base pay')).toBeVisible();
  await fill(page, { 'Amount in Kč': '96 500,50' });
  await expect(page.getByText(`${year} preview, ${kc('1 158 006')}`)).toBeVisible(); // Before it is saved.
  await click(page, 'Save');
  await expect(row(page, 'Base pay')).toContainText(kc('96 500,50'));

  await row(page, 'Base pay').click();
  await click(page, 'Remove Base pay');
  await expect(page.getByText('Base pay was removed.')).toBeVisible();
  await expect(row(page, 'Base pay')).toHaveCount(0);
  await click(page, 'Undo');
  await expect(row(page, 'Base pay')).toContainText(kc('96 500,50'));

  await click(page, 'Edit Northwind');
  await click(page, 'Remove Northwind with its items');
  await expect(row(page, 'Base pay')).toHaveCount(0);
  await click(page, 'Undo');
  await expect(row(page, 'Base pay')).toBeVisible();
});

test('a raise from a month on leaves the months before as they were', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Base pay', amount: '95000' });
  await row(page, 'Base pay').click();
  const newAmount = page.getByLabel('New amount in Kč');
  const from = page.getByLabel('From');

  await click(page, 'Add a change, such as a raise');
  await newAmount.fill('105000');
  await from.nth(1).selectOption(`${year}-07`);
  await expect(page.getByText(`${year} preview, ${kc('1 200 000')}`)).toBeVisible();
  await click(page, 'Save');
  await bar(page, 'June').click();
  await expect(row(page, 'Base pay')).toContainText(`${kc('105 000')} from July ${year}`);
  await bar(page, 'July').click();
  await expect(row(page, 'Base pay')).toContainText(kc('105 000'));
  await expect(row(page, 'Base pay')).not.toContainText('from');
  await expect(line(page, 'In the bank')).toContainText(kc('1 200 000'));

  await row(page, 'Base pay').click();
  await expect(newAmount).toBeVisible();
  await page.reload();
  await expect(newAmount).toHaveValue('105\u00a0000');
  await expect(from.nth(1)).toHaveValue(`${year}-07`);
  await page.getByLabel('To', { exact: true }).selectOption(`${year}-09`);
  await click(page, 'Save');
  await expect(row(page, 'Base pay')).toContainText(`September ${year}`);
  // An income with nothing more to come is only in the months before.
  await bar(page, 'October').click();
  await expect(page.getByRole('heading', { name: 'Northwind' })).toHaveCount(0);
  await bar(page, 'September').click();
  await row(page, 'Base pay').click();
  await click(page, 'Remove this change');
  await click(page, 'Save');
  await expect(line(page, 'In the bank')).toContainText(kc('855 000'));
});

test('a client that pays the next month, with a bonus on the invoices of chosen months', async ({ tab: page, server }) => {
  await open(page, server);
  await click(page, 'New income');
  await fill(page, { Name: 'Northwind' });
  await page.getByLabel('Money arrives').selectOption('1');
  await click(page, 'Save');
  await expect(page.getByText('Money arrives the next month')).toBeVisible();

  await click(page, 'Add pay or deduction');
  await fill(page, { Name: 'Bonus', 'Amount in Kč': '28500' });
  await click(page, 'Quarterly');
  await click(page, 'Custom');
  await page.getByRole('checkbox', { name: 'Jan', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Dec', exact: true }).click();
  await expect(page.getByText(`First in the bank in May ${year}.`)).toBeVisible();
  await expect(page.getByText(`Invoiced in ${year}, ${kc('114 000')}`)).toBeVisible();
  await expect(page.getByText(`In the bank in ${year}, ${kc('85 500')}`)).toBeVisible(); // December arrives in January.
  await click(page, 'Save');
  await expect(row(page, 'Bonus')).toContainText('Apr, Jul, Oct, Dec');

  await click(page, 'Add pay or deduction');
  await fill(page, { Name: 'Base pay', 'Amount in Kč': '100000' });
  await page.getByLabel('From').selectOption(`${year - 1}-12`);
  await expect(page.getByText(`First in the bank in January ${year}.`)).toBeVisible();
  await click(page, 'Save');
  await expect(line(page, 'Invoiced')).toContainText(kc('1 314 000'));
  await expect(line(page, 'In the bank')).toContainText(kc('1 285 500'));
  await expect(line(page, 'Paid in a different year')).toContainText(kc('−28 500'));

  await click(page, 'Edit Northwind');
  await expect(page.getByLabel('Money arrives')).toHaveValue('1');
  await page.getByLabel('Money arrives').selectOption('0');
  await click(page, 'Save');
  await expect(page.getByText('Money arrives the next month')).toBeHidden();
  await expect(line(page, 'In the bank')).toContainText(kc('1 314 000'));
});

test('one-time pay is added from a month, for a client that pays later', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await click(page, 'New income');
  await fill(page, { Name: 'Lumen Studio' });
  await page.getByLabel('Money arrives').selectOption('1');
  await click(page, 'Save');
  await expect(page.getByRole('heading', { name: 'Lumen Studio' })).toBeVisible();
  await bar(page, 'June').click();
  await expect(page.getByText('Nothing one-time this month')).toBeVisible();

  await click(page, 'Add one-time pay or deduction');
  await fill(page, { Name: 'Workshop', 'Amount in Kč': '15000' });
  const month = page.getByLabel('Month', { exact: true });
  await expect(month).toHaveValue(`${year}-06`);
  // The money arrives in the same month, so the invoice is from the one before.
  await page.getByLabel('Paid by').selectOption({ label: 'Lumen Studio' });
  await expect(month).toHaveValue(`${year}-05`);
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Workshop');
  await month.selectOption(`${year}-08`);
  await click(page, 'Save');
  // Its month is shown.
  await expect(bar(page, 'September')).toHaveAttribute('aria-pressed', 'true');
  await expect(row(page, 'Workshop')).toContainText('Lumen Studio, invoice from August');
  await expect(bar(page, 'September')).toHaveAccessibleName(new RegExp(`one-time ${kc('15 000')}`));
});

test('amounts that are over are folded into earlier amounts', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await click(page, 'Add pay or deduction');
  await fill(page, { Name: 'Base pay', 'Amount in Kč': '80000' });
  await page.getByLabel('From').selectOption(`${year - 1}-01`);
  await click(page, 'Add a change, such as a raise');
  await fill(page, { 'New amount in Kč': '95000' });
  await page.getByLabel('From').nth(1).selectOption(`${year - 1}-02`);
  await click(page, 'Save');
  await expect(row(page, 'Base pay')).toContainText(kc('95 000'));

  await row(page, 'Base pay').click();
  await expect(page.getByLabel('New amount in Kč')).toHaveValue('95\u00a0000');
  await expect(page.getByLabel('Amount in Kč', { exact: true })).toHaveCount(0);
  await click(page, 'Show earlier amounts (1)');
  await expect(page.getByLabel('Amount in Kč', { exact: true })).toHaveValue('80\u00a0000');
});

test('says what is wrong in the form, and saves nothing until it is right', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await click(page, 'Add pay or deduction');
  await click(page, 'Save');
  await expect(page.getByText('Enter a name')).toBeVisible();
  await expect(page.getByText('Enter a number, such as 72 369,50')).toBeVisible();

  await fill(page, { Name: 'Base pay', 'Amount in Kč': '95000' });
  await click(page, 'Add a change, such as a raise');
  await fill(page, { 'New amount in Kč': '105000' });
  await page.getByLabel('From').nth(1).selectOption(`${year}-01`);
  await expect(page.getByText(`Choose a month after January ${year}`)).toBeVisible();
  await click(page, 'Save');
  await expect(row(page, 'Base pay')).toHaveCount(0);
  await page.getByLabel('From').nth(1).selectOption(`${year}-02`);
  await click(page, 'Save');
  await expect(row(page, 'Base pay')).toBeVisible();
});

test('a form closes after saving, and its line says so for a moment', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  await expect(page.getByLabel('Name')).toHaveCount(0);
  await addItem(page, { name: 'Base pay', amount: '95000' });
  await expect(row(page, 'Base pay')).toContainText('Saved');
  await expect(page.getByLabel('Name')).toHaveCount(0);
  await expect(page).toHaveURL(`${server.url}/income`);
  await expect(page.getByText(`Who pays you in ${year}`)).toBeVisible();
  await expect(row(page, 'Base pay')).not.toContainText('Saved');

  await row(page, 'Base pay').click();
  await fill(page, { 'Amount in Kč': '1' });
  await click(page, 'Close');
  await answer(page, 'Discard changes');
  await expect(page.getByLabel('Name')).toHaveCount(0);
  await expect(row(page, 'Base pay')).toContainText(kc('95 000'));
  await expect(row(page, 'Base pay')).not.toContainText('Saved');
});

test('on a wide screen a form is a window over the list, and who pays is beside the months', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Base pay', amount: '95000' });
  await addItem(page, { name: 'Office rental', amount: '8000', invoiceOnly: true });
  await click(page, 'New income');
  await fill(page, { Name: 'Lumen Studio' });
  await page.getByLabel('Money arrives').selectOption('1');
  await click(page, 'Save');
  await expect(page.getByRole('heading', { name: 'Lumen Studio' })).toBeVisible();
  await addItem(page, { name: 'Retainer', amount: '22000' });

  await expect(line(page, 'Invoiced')).toContainText(kc('1 500 000'));
  await expect(line(page, 'On the invoice only')).toContainText(kc('−96 000'));
  await expect(line(page, 'Paid in a different year')).toContainText(kc('−22 000'));
  await expect(line(page, 'In the bank')).toContainText(kc('1 382 000'));
  await expect(page.getByRole('progressbar', { name: 'Northwind, share of the year' })).toHaveAttribute('aria-valuenow', '82');
  await expect(bar(page, 'January')).toHaveAccessibleName(new RegExp(kc('95 000')));
  await expect(bar(page, 'February')).toHaveAccessibleName(new RegExp(kc('117 000')));

  // Nothing behind it moves, not even the navigation.
  const places = () => Promise.all([row(page, 'Base pay'), row(page, 'Retainer'), page.getByRole('link', { name: 'Taxes' })].map((one) => one.boundingBox()));
  const before = await places();
  await row(page, 'Base pay').click();
  await expect(form(page, 'Base pay')).toBeVisible();
  expect(await places()).toEqual(before);
  const save = (await page.getByRole('button', { name: 'Save', exact: true }).boundingBox())!;
  expect(save.x + save.width / 2).toBeCloseTo(page.viewportSize()!.width / 2, 0);
  await click(page, 'Close');
  await expect(page.getByLabel('Name')).toHaveCount(0);
  expect(await places()).toEqual(before);

  await page.getByRole('button', { name: 'Add pay or deduction' }).first().click();
  await expect(form(page, 'New pay or deduction')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Remove/ })).toHaveCount(0);
  await click(page, 'Close');
  await click(page, 'Edit Lumen Studio');
  await expect(form(page, 'Edit income')).toBeVisible();

  await page.goto(`${server.url}/income/gone`);
  await expect(page.getByText('This was removed, maybe on another device.')).toBeVisible();
  await click(page, 'Close');
  await expect(page).toHaveURL(`${server.url}/income`);
  await expect(row(page, 'Base pay')).toBeVisible();
});

test('a form closes in every usual way, and gives the keyboard back', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Base pay', amount: '95000' });
  const base = form(page, 'Base pay');
  await expect(page).toHaveURL(`${server.url}/income`);

  await row(page, 'Base pay').focus();
  await page.keyboard.press('Enter');
  await expect(base).toBeVisible();
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab');
    expect(await base.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(base).toHaveCount(0);
  await expect(row(page, 'Base pay')).toBeFocused();

  await row(page, 'Base pay').click();
  await pressOutside(page);
  await expect(base).toHaveCount(0);

  await row(page, 'Base pay').click();
  await expect(base).toBeVisible();
  await page.goBack();
  await expect(base).toHaveCount(0);
  await expect(row(page, 'Base pay')).toBeVisible();
  await expect(page).toHaveURL(`${server.url}/income`);
});

test('Escape in an open dropdown closes only the dropdown', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await click(page, 'Edit Northwind');
  const arrives = page.getByLabel('Money arrives');
  await arrives.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Escape');
  await expect(form(page, 'Edit income')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(form(page, 'Edit income')).toHaveCount(0);
});

test('a mistake that isn’t in view is scrolled to', async ({ tab: page, server }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await open(page, server);
  await addStream(page, 'Northwind');
  await click(page, 'Add pay or deduction');
  await fill(page, { 'Amount in Kč': '1' });
  await page.getByRole('checkbox', { name: /Reaches my bank/ }).scrollIntoViewIfNeeded();
  await expect(page.getByLabel('Name')).not.toBeInViewport();
  await click(page, 'Save');
  await expect(page.getByText('Enter a name')).toBeInViewport({ ratio: 1 });
});

test('leaving unsaved changes asks what to do with them', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Office rental', amount: '8000' });
  const amount = page.getByLabel('Amount in Kč');

  await row(page, 'Office rental').click();
  await fill(page, { 'Amount in Kč': '9000' });
  await click(page, 'Close');
  await answer(page, 'Keep editing');
  await expect(amount).toHaveValue('9000');
  // Escape opens the question, and then closes only that.
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(amount).toHaveValue('9000');
  await pressOutside(page);
  await answer(page, 'Discard changes');
  await expect(amount).toHaveCount(0);
  await expect(row(page, 'Office rental')).toContainText(kc('8 000'));

  // Something that can't be saved stays, and says why.
  await row(page, 'Office rental').click();
  await fill(page, { 'Amount in Kč': 'a lot' });
  await click(page, 'Close');
  await answer(page, 'Save');
  await expect(page.getByText('Enter a number, such as 72 369,50')).toBeVisible();
  await fill(page, { 'Amount in Kč': '7000' });
  await click(page, 'Close');
  await answer(page, 'Save');
  await expect(amount).toHaveCount(0);
  await expect(row(page, 'Office rental')).toContainText(kc('7 000'));

  // Without changes nothing is asked.
  await row(page, 'Office rental').click();
  await click(page, 'Close');
  await expect(amount).toHaveCount(0);
});

test('closing the page with unsaved changes makes the browser ask', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await click(page, 'Add pay or deduction');
  await fill(page, { Name: 'Base pay' });
  const asked = page.waitForEvent('dialog');
  await page.evaluate(() => setTimeout(() => location.reload()));
  const question = await asked;
  expect(question.type()).toBe('beforeunload');
  await question.dismiss();
  await expect(page.getByLabel('Name')).toHaveValue('Base pay');
  await click(page, 'Close');
  await answer(page, 'Discard changes');
  let more = 0;
  page.on('dialog', (one) => (more++, one.accept()));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Northwind' })).toBeVisible();
  expect(more).toBe(0);
});

test('on a phone the back button asks about unsaved changes too', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Base pay', amount: '95000' });
  await expect(row(page, 'Base pay')).toContainText('Saved');
  const list = page.getByRole('button', { name: 'New income' });

  await row(page, 'Base pay').click();
  await fill(page, { 'Amount in Kč': '96000' });
  await page.goBack();
  await answer(page, 'Keep editing');
  await expect(page.getByLabel('Amount in Kč')).toHaveValue('96000');
  await page.goBack();
  await answer(page, 'Discard changes');
  await expect(list).toBeVisible();
  await expect(row(page, 'Base pay')).toContainText(kc('95 000'));

  await row(page, 'Base pay').click();
  await fill(page, { 'Amount in Kč': '97000' });
  await page.goBack();
  await answer(page, 'Save');
  await expect(list).toBeVisible();
  await expect(row(page, 'Base pay')).toContainText(kc('97 000'));
});

test('on a phone a form is pulled up over the bar, and has its own address', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Base pay', amount: '95000' });
  await expect(page).toHaveURL(`${server.url}/income`);

  await row(page, 'Base pay').click();
  await expect(page.getByRole('heading', { name: 'Base pay' })).toBeVisible();
  const covers = (name: string) =>
    page.getByRole('link', { name }).evaluate((link) => {
      const { x, y, width, height } = link.getBoundingClientRect();
      return !link.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    });
  expect(await covers('Overview')).toBe(true);
  const bottomSave = (await page.getByRole('button', { name: 'Save', exact: true }).boundingBox())!;
  expect(bottomSave.y + bottomSave.height).toBeGreaterThan(PHONE.height - 40);
  await expect(page.getByText('In thousands of Kč')).toBeAttached();
  const bottom = await page.getByRole('button', { name: 'Add a change' }).boundingBox();
  const next = await page.getByLabel('To', { exact: true }).boundingBox();
  expect(next!.y - bottom!.y).toBeLessThan(120); // No hole in the form.
  await fill(page, { 'Amount in Kč': '96000' });
  await click(page, 'Back to Incomes');
  await answer(page, 'Save');
  await expect(row(page, 'Base pay')).toContainText(kc('96 000'));

  // A form opened from its address has the list behind it.
  await row(page, 'Base pay').click();
  await expect(page.getByLabel('Amount in Kč')).toBeVisible();
  const address = page.url();
  await page.reload();
  await expect(page.getByLabel('Amount in Kč')).toHaveValue('96\u00a0000');
  await expect(row(page, 'Base pay')).toBeVisible();
  await click(page, 'Back to Incomes');
  await expect(page.getByLabel('Amount in Kč')).toHaveCount(0);
  await expect(page).toHaveURL(`${server.url}/income`);

  // What is typed stays when the window gets wider.
  await page.goto(address);
  await fill(page, { 'Amount in Kč': '97000' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
  await expect(page.getByLabel('Amount in Kč')).toHaveValue('97000');
  await page.setViewportSize(PHONE);
  await click(page, 'Save');

  // A short form is only as high as it needs to be.
  await click(page, 'Edit Northwind');
  const middle = async (button: Locator) => {
    const { x, y, width, height } = (await button.boundingBox())!;
    return { x: x + width / 2, y: y + height / 2 };
  };
  const heading = page.getByRole('heading', { name: 'Edit income' });
  const [cross, name, trash] = await Promise.all([page.getByRole('button', { name: 'Close' }), heading, page.getByRole('button', { name: /^Remove/ })].map(middle));
  expect(name!.y).toBeGreaterThan(PHONE.height / 3);
  expect(cross!.x).toBeLessThan(60);
  expect(name!.x).toBeCloseTo(PHONE.width / 2, 0);
  expect(trash!.x).toBeGreaterThan(PHONE.width - 60);

  // Wider than a phone it is a window, also over the bottom bar. A pull-up is as wide as the screen.
  const save = async () => (await page.getByRole('button', { name: 'Save', exact: true }).boundingBox())!;
  await page.setViewportSize({ width: 480, height: PHONE.height });
  await expect.poll(async () => (await save()).width).toBeGreaterThan(440);
  expect((await save()).y).toBeGreaterThan(PHONE.height - 100);
  await page.setViewportSize({ width: 850, height: PHONE.height });
  await expect.poll(async () => (await save()).y).toBeLessThan(PHONE.height - 200);
  expect((await middle(heading)).x).toBeCloseTo(425, 0);
  await expect(page.getByRole('link', { name: 'Overview' })).toBeAttached();
  await page.setViewportSize(PHONE);
  await click(page, 'Close');

  await row(page, 'Base pay').click();
  await click(page, 'Remove Base pay');
  await click(page, 'Undo');
  await expect(row(page, 'Base pay')).toBeVisible();
});

test('without a connection nothing is lost: the form stays, and saving works once the server is back', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Office rental', amount: '8000' });

  await server.stop();
  await click(page, 'Add pay or deduction');
  await fill(page, { Name: 'Bonus', 'Amount in Kč': '500' });
  await click(page, 'Save');
  await expect(page.getByText('This was not saved. There is no connection to the server.')).toBeVisible();
  await expect(page.getByText('There is no connection to the server. Changes can’t be saved until it is back.')).toBeVisible();
  await expect(row(page, 'Office rental')).toBeVisible(); // What was on the screen stays.
  await expect(page.getByLabel('Name')).toHaveValue('Bonus');

  await server.start();
  await click(page, 'Save');
  await expect(row(page, 'Bonus')).toHaveCount(1);
  await expect(page.getByText('Changes can’t be saved until it is back.')).toBeHidden();
});

// High enough that nothing has to scroll.
for (const [name, size] of [['a computer', { width: 1280, height: 1200 }], ['a phone', { width: 390, height: 1400 }]] as const) {
  test(`on ${name}, what was removed is said over the bottom of the page, and goes away by itself`, async ({ tab: page, server }) => {
    await page.setViewportSize(size);
    await open(page, server);
    await addStream(page, 'Northwind');
    await addItem(page, { name: 'Base pay', amount: '95000' });
    const first = page.getByText(/^One-time in /).first();
    const before = await first.boundingBox();
    await row(page, 'Base pay').click();
    await click(page, 'Remove Base pay');
    const notice = page.getByTestId('notice');
    await expect(notice).toContainText('Base pay was removed.');
    expect((await first.boundingBox())!.y).toBe(before!.y);
    const { y, height } = (await notice.boundingBox())!;
    const bar = await page.getByRole('navigation', { name: 'Main' }).boundingBox();
    const end = name === 'a phone' ? bar!.y : size.height;
    expect(y).toBeGreaterThan(end - 100);
    expect(y + height).toBeLessThan(end);

    // Not while it is being used.
    await notice.hover();
    await page.waitForTimeout(11_000);
    await expect(notice).toBeVisible();
    await page.mouse.move(5, 5);
    await expect(notice).toBeHidden({ timeout: 15_000 });
    await expect(row(page, 'Base pay')).toHaveCount(0);
  });
}

test('without a connection, Undo says so and can be pressed again', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Base pay', amount: '95000' });
  await row(page, 'Base pay').click();
  await click(page, 'Remove Base pay');
  await expect(page.getByText('Base pay was removed.')).toBeVisible();
  await server.stop();
  await click(page, 'Undo');
  await expect(page.getByTestId('notice')).toHaveText(/^Base pay was not brought back\. There is no connection to the server\./);
  await server.start();
  await click(page, 'Undo');
  await expect(row(page, 'Base pay')).toBeVisible();
  await expect(page.getByTestId('notice')).toHaveCount(0);
});

test('says when a removal was not saved', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Office rental', amount: '8000' });
  await row(page, 'Office rental').click();
  await server.stop();
  await click(page, 'Remove Office rental');
  await expect(page.getByText('This was not removed. There is no connection to the server.')).toBeVisible();
  await expect(form(page, 'Office rental')).toBeVisible();
});

test('opens by itself when the server comes back', async ({ tab: page, server }) => {
  // The page itself comes from the server, so only its data can be missing.
  let broken = true;
  await page.route('**/api/**', (route) => (broken ? route.abort() : route.continue()));
  await page.goto(`${server.url}/income`);
  await expect(page.getByText('There is no connection to the server.').first()).toBeVisible();
  broken = false;
  await expect(page.getByRole('button', { name: 'New income' })).toBeVisible({ timeout: 15_000 });
});

test('another browser gets the changes, but not over what is being typed', async ({ newBrowser, server }) => {
  test.setTimeout(60_000);
  const [a, b] = await Promise.all([0, 1].map(async () => (await newBrowser()).newPage()));
  await open(a!, server);
  await open(b!, server);
  await addStream(a!, 'Northwind');
  await addItem(a!, { name: 'Office rental', amount: '8000' });
  await expect(row(b!, 'Office rental')).toBeVisible({ timeout: 15_000 }); // It looks every 10 seconds.
  await row(b!, 'Office rental').click();
  await expect(b!.getByLabel('Amount in Kč')).toHaveValue('8\u00a0000');

  await fill(b!, { Name: 'Desk rental' });
  await row(a!, 'Office rental').click();
  await fill(a!, { 'Amount in Kč': '9000' });
  await click(a!, 'Save');
  await expect(line(b!, 'In the bank')).toContainText(kc('108 000'), { timeout: 15_000 });
  await expect(b!.getByLabel('Name')).toHaveValue('Desk rental');
  // Only the name was changed here, so the new amount from the other browser stays.
  await click(b!, 'Save');
  await expect(row(b!, 'Desk rental')).toContainText(kc('9 000'));
  await row(b!, 'Desk rental').click();
  await expect(b!.getByLabel('Amount in Kč')).toHaveValue('9\u00a0000');
  await expect(row(a!, 'Desk rental')).toContainText(kc('9 000'), { timeout: 15_000 });
  await row(a!, 'Desk rental').click();
  await expect(a!.getByLabel('Name')).toHaveValue('Desk rental');
});

test('many saves from three tabs at once are all kept', async ({ newBrowser, server }) => {
  const context = await newBrowser();
  const tabs = [await context.newPage(), await context.newPage(), await context.newPage()];
  await open(tabs[0]!, server);
  await addStream(tabs[0]!, 'Northwind');
  await open(tabs[1]!, server);
  await open(tabs[2]!, server);
  await Promise.all(
    tabs.map(async (tab, t) => {
      for (let i = 0; i < 5; i++) await addItem(tab, { name: `Tab ${t} item ${i}`, amount: `${i}` });
    }),
  );
  for (const tab of tabs) await expect(tab.getByRole('button', { name: /^Tab \d item/ })).toHaveCount(15, { timeout: 15_000 });
});

test('every place in the menus opens, and is marked as the current one', async ({ tab: page, server }) => {
  await page.goto(server.url);
  for (const name of ['Incomes', 'Taxes', 'Expenses', 'Investments', 'Settings', 'Overview']) {
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(page.locator('[aria-current=page]')).toHaveAccessibleName(name);
  }
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(status(page)).toHaveText('Everything is saved');

  await page.setViewportSize(PHONE);
  for (const name of ['Incomes', 'Expenses', 'Investments', 'Taxes', 'Settings', 'Overview']) {
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(page.locator('[aria-current=page]')).toHaveAccessibleName(name);
  }
});

test('an unknown address says so', async ({ tab: page, server }) => {
  await page.goto(`${server.url}/nowhere`);
  await expect(page.getByRole('heading', { name: 'Nothing here' })).toBeVisible();
});

test('closing a form while it saves waits for that, without a question', async ({ tab: page, server }) => {
  await seed(server, sampleYear(year));
  await page.goto(`${server.url}/income`);
  await expect(row(page, 'Base pay')).toBeVisible({ timeout: 15_000 });
  let finish = () => {};
  const held = new Promise<void>((resolve) => (finish = resolve));
  await page.route('**/api/v1/edits', async (route) => {
    await held;
    await route.continue();
  });
  await row(page, 'Base pay').click();
  await fill(page, { Name: 'Salary' });
  await click(page, 'Save');
  await click(page, 'Close');
  await expect(page.getByText('Save your changes?')).toHaveCount(0);
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Salary');
  finish();
  await expect(page.getByLabel('Name', { exact: true })).toHaveCount(0);
  await expect(row(page, 'Salary')).toBeVisible();
  await expect(page.getByText('Save your changes?')).toHaveCount(0);
});

test('money that was postponed is in its new month, and the phone gets to it with the list of years', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await page.emulateMedia({ colorScheme: 'dark' });
  await seed(server, sampleYear(year));
  await page.goto(`${server.url}/income`);
  await expect(line(page, 'Paid in a different year')).toContainText(kc('−123 500'), { timeout: 15_000 });
  await expect(bar(page, 'December')).toHaveAccessibleName(new RegExp(`${kc('22 000')}, postponed ${kc('95 000')}`));
  await bar(page, 'January').click();
  await page.getByRole('combobox', { name: 'Year' }).selectOption(`${year + 1}`);
  await expect(page.getByText(`Who pays you in ${year + 1}`)).toBeVisible();
  await expect(page.getByRole('button', { name: `January ${year + 1}, ${kc('269 000')}` })).toHaveAttribute('aria-pressed', 'true');
  await expect(line(page, 'Paid in a different year')).toContainText(kc('123 500'));
});
