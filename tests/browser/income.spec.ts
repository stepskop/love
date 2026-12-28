import { addItem, addStream, click, expect, answer, dialog, fill, open, row, sampleYear, seed, status, test } from './fixtures';

// These run in the real current year, so the plan is for this year or, in December, the next one.
const now = new Date();
const year = now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
const PHONE = { width: 390, height: 844 };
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
  await expect(row(page, 'Office rental')).toContainText('Every month, invoice only');
  await expect(row(page, 'Unpaid week')).toContainText('Once, in March');

  await click(page, 'New stream');
  await fill(page, { Name: 'Lumen Studio' });
  await click(page, 'Save');
  await expect(page.getByRole('heading', { name: 'Lumen Studio' })).toBeVisible();
  await addItem(page, { name: 'Retainer', amount: '22000' });
  await expect(page.getByText(`${kc('1 350 000')} a year`)).toBeVisible();
  await expect(page.getByText(`${kc('264 000')} a year`)).toBeVisible();
  await expect(page.getByText(kc('1 614 000'), { exact: true })).toBeVisible();
  await expect(page.getByText(kc('1 518 000'), { exact: true })).toBeVisible();

  // The address says what is open, so all of it is there after a reload.
  await row(page, 'Quarterly bonus').click();
  await expect(page.getByText(`${year} preview, ${kc('114 000')}`)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Amount in Kč')).toHaveValue('28\u00a0500');
  await expect(page.getByText(kc('1 518 000'), { exact: true })).toBeVisible();
});

test('an item can be changed, removed and brought back', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Base pay', amount: '95000' });
  await row(page, 'Base pay').click();
  await expect(page.getByRole('heading', { name: 'Editing Base pay' })).toBeVisible();
  await fill(page, { 'Amount in Kč': '96 500,50' });
  await expect(page.getByText(`${year} preview, ${kc('1 158 006')}`)).toBeVisible(); // Before it is saved.
  await click(page, 'Save');
  await expect(row(page, 'Base pay')).toContainText(kc('96 500,50'));

  await row(page, 'Base pay').click();
  await click(page, 'Remove');
  await expect(page.getByText('Base pay was removed.')).toBeVisible();
  await expect(row(page, 'Base pay')).toHaveCount(0);
  await click(page, 'Undo');
  await expect(row(page, 'Base pay')).toContainText(kc('96 500,50'));

  await click(page, 'Edit Northwind');
  await click(page, 'Remove with its items');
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
  await expect(row(page, 'Base pay')).toContainText(`Every month, ${kc('105 000')} from Jul`);
  await expect(page.getByText(`${kc('1 200 000')} a year`)).toBeVisible();

  await row(page, 'Base pay').click();
  await expect(newAmount).toBeVisible();
  await page.reload();
  await expect(newAmount).toHaveValue('105\u00a0000');
  await expect(from.nth(1)).toHaveValue(`${year}-07`);
  await page.getByLabel('To', { exact: true }).selectOption(`${year}-09`);
  await click(page, 'Save');
  await expect(row(page, 'Base pay')).toContainText('Jan to Sep');
  await row(page, 'Base pay').click();
  await click(page, 'Remove this change');
  await click(page, 'Save');
  await expect(page.getByText(`${kc('855 000')} a year`)).toBeVisible();
});

test('a client that pays the next month, with a bonus on the invoices of chosen months', async ({ tab: page, server }) => {
  await open(page, server);
  await click(page, 'New stream');
  await fill(page, { Name: 'Northwind' });
  await page.getByLabel('Money arrives').selectOption('1');
  await click(page, 'Save');
  await expect(page.getByText('Money arrives the next month')).toBeVisible();

  await click(page, 'Add income or deduction');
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

  await click(page, 'Add income or deduction');
  await fill(page, { Name: 'Base pay', 'Amount in Kč': '100000' });
  await page.getByLabel('From').selectOption(`${year - 1}-12`);
  await expect(page.getByText(`First in the bank in January ${year}.`)).toBeVisible();
  await click(page, 'Save');
  await expect(page.getByText(kc('1 314 000'), { exact: true })).toBeVisible();
  await expect(page.getByText(kc('1 285 500'), { exact: true })).toBeVisible();

  await click(page, 'Edit Northwind');
  await expect(page.getByLabel('Money arrives')).toHaveValue('1');
  await page.getByLabel('Money arrives').selectOption('0');
  await click(page, 'Save');
  await expect(page.getByText('Money arrives the next month')).toBeHidden();
  await expect(page.getByText(kc('1 314 000'), { exact: true })).toHaveCount(2);
});

test('amounts that are over are folded into earlier amounts', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await click(page, 'Add income or deduction');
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
  await click(page, 'Add income or deduction');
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
  await expect(page.getByRole('status')).toHaveText('Saved');
  await expect(page.getByLabel('Name')).toHaveCount(0);
  await addItem(page, { name: 'Base pay', amount: '95000' });
  await expect(row(page, 'Base pay')).toContainText('Saved');
  await expect(page.getByLabel('Name')).toHaveCount(0);
  await expect(page).toHaveURL(`${server.url}/income`);
  await expect(page.getByText(`Reaches your bank in ${year}`)).toBeVisible();
  await expect(row(page, 'Base pay')).not.toContainText('Saved');

  await row(page, 'Base pay').click();
  await expect(page.getByText('Unsaved changes')).toBeHidden();
  await fill(page, { 'Amount in Kč': '1' });
  await expect(page.getByText('Unsaved changes')).toBeVisible();
  await click(page, 'Cancel');
  await expect(page.getByLabel('Name')).toHaveCount(0);
  await expect(row(page, 'Base pay')).toContainText(kc('95 000'));
  await expect(row(page, 'Base pay')).not.toContainText('Saved');
});

test('on a wide screen a form takes the place of its line, beside the year', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Base pay', amount: '95000' });
  await addItem(page, { name: 'Office rental', amount: '8000', invoiceOnly: true });
  await expect(page.getByText('Who pays you')).toHaveCount(0); // Only one does.
  await click(page, 'New stream');
  await fill(page, { Name: 'Lumen Studio' });
  await page.getByLabel('Money arrives').selectOption('1');
  await click(page, 'Save');
  await expect(page.getByRole('heading', { name: 'Lumen Studio' })).toBeVisible();
  await addItem(page, { name: 'Retainer', amount: '22000' });

  const line = (name: string) => page.getByText(name, { exact: true }).locator('..');
  await expect(line('Invoiced')).toContainText(kc('1 500 000'));
  await expect(line('On the invoice only')).toContainText(kc('−96 000'));
  await expect(line('Paid in a different year')).toContainText(kc('−22 000'));
  await expect(page.getByText(kc('1 382 000'), { exact: true })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Northwind, share of the year' })).toHaveAttribute('aria-valuenow', '82');
  await expect(page.getByRole('img', { name: `Jan ${kc('95 000')}, Feb ${kc('117 000')}` })).toBeVisible();

  const top = async (one: ReturnType<typeof page.getByText>) => (await one.boundingBox())!.y;
  await row(page, 'Base pay').click();
  await expect(row(page, 'Base pay')).toHaveCount(0);
  const form = page.getByRole('heading', { name: 'Editing Base pay' });
  expect(await top(form)).toBeGreaterThan(await top(page.getByRole('heading', { name: 'Northwind' })));
  // The lines below are still moving down.
  await expect(async () => expect(await top(page.getByRole('button', { name: 'Save', exact: true }))).toBeLessThan(await top(row(page, 'Office rental')))).toPass();
  await expect(page.getByText(`Reaches your bank in ${year}`)).toBeVisible();
  await click(page, 'Cancel');

  // A new item is in its own stream, and a stream is changed where its name is.
  await page.getByRole('button', { name: 'Add income or deduction' }).first().click();
  const lumen = page.getByRole('heading', { name: 'Lumen Studio' });
  expect(await top(page.getByRole('heading', { name: 'New income or deduction' }))).toBeLessThan(await top(lumen));
  await click(page, 'Cancel');
  await click(page, 'Edit Lumen Studio');
  await expect(lumen).toHaveCount(0);
  expect(await top(page.getByRole('heading', { name: 'Edit stream' }))).toBeLessThan(await top(row(page, 'Retainer')));

  // Something that is gone has no line.
  await page.goto(`${server.url}/income?open=gone`);
  await expect(page.getByText('This was removed, maybe on another device.')).toBeVisible();
  await expect(row(page, 'Base pay')).toBeVisible();
});

test('leaving unsaved changes asks what to do with them', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Base pay', amount: '95000' });
  await addItem(page, { name: 'Office rental', amount: '8000' });
  const amount = page.getByLabel('Amount in Kč');

  // Another line.
  await row(page, 'Office rental').click();
  await fill(page, { 'Amount in Kč': '9000' });
  await row(page, 'Base pay').click();
  await answer(page, 'Keep editing');
  await expect(amount).toHaveValue('9000');
  await row(page, 'Base pay').click();
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(amount).toHaveValue('9000');
  await row(page, 'Base pay').click();
  await answer(page, 'Discard changes');
  await expect(page.getByLabel('Name')).toHaveValue('Base pay');
  await expect(row(page, 'Office rental')).toContainText(kc('8 000'));

  await fill(page, { 'Amount in Kč': '96000' });
  await row(page, 'Office rental').click();
  await answer(page, 'Save');
  await expect(page.getByLabel('Name')).toHaveValue('Office rental');
  await expect(row(page, 'Base pay')).toContainText(kc('96 000'));

  // Something that can't be saved stays, and says why.
  await fill(page, { 'Amount in Kč': 'a lot' });
  await page.getByRole('link', { name: 'Spending' }).click();
  await answer(page, 'Save');
  await expect(page.getByText('Enter a number, such as 72 369,50')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Income streams' })).toBeVisible();

  // Another screen. The form is closed when the person comes back.
  await fill(page, { 'Amount in Kč': '7000' });
  await page.getByRole('link', { name: 'Spending' }).click();
  await answer(page, 'Save');
  await expect(page.getByRole('heading', { name: 'Spending' })).toBeVisible();
  await page.getByRole('link', { name: 'Income' }).click();
  await expect(row(page, 'Office rental')).toContainText(kc('7 000'));
  await expect(amount).toHaveCount(0);
  await row(page, 'Office rental').click();
  await fill(page, { 'Amount in Kč': '1' });
  await page.getByRole('link', { name: 'Taxes' }).click();
  await answer(page, 'Discard changes');
  await expect(page.getByRole('heading', { name: 'Taxes', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Income' }).click();
  await expect(row(page, 'Office rental')).toContainText(kc('7 000'));
  await expect(amount).toHaveCount(0);

  // Without changes nothing is asked.
  await row(page, 'Office rental').click();
  await row(page, 'Base pay').click();
  await expect(page.getByLabel('Name')).toHaveValue('Base pay');
});

test('closing the page with unsaved changes makes the browser ask', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await click(page, 'Add income or deduction');
  await fill(page, { Name: 'Base pay' });
  const asked = page.waitForEvent('dialog');
  await page.evaluate(() => setTimeout(() => location.reload()));
  const question = await asked;
  expect(question.type()).toBe('beforeunload');
  await question.dismiss();
  await expect(page.getByLabel('Name')).toHaveValue('Base pay');
  await click(page, 'Cancel');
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
  const list = page.getByRole('button', { name: 'New stream' });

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

  // The tab of this screen, and another one.
  await row(page, 'Base pay').click();
  await fill(page, { 'Amount in Kč': '98000' });
  await page.getByRole('link', { name: 'Income' }).click();
  await answer(page, 'Discard changes');
  await expect(list).toBeVisible();
  await row(page, 'Base pay').click();
  await fill(page, { 'Amount in Kč': '98000' });
  await page.getByRole('link', { name: 'Spending' }).click();
  await answer(page, 'Save');
  await expect(page.getByRole('heading', { name: 'Spending' })).toBeVisible();
  await page.getByRole('link', { name: 'Income' }).click();
  await expect(list).toBeVisible();
  await expect(row(page, 'Base pay')).toContainText(kc('98 000'));
});

test('on a phone the form is its own screen', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Base pay', amount: '95000' });
  await expect(page).toHaveURL(`${server.url}/income`);

  await row(page, 'Base pay').click();
  await expect(page.getByRole('heading', { name: 'Base pay' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New stream' })).toBeHidden();
  const bottom = await page.getByRole('button', { name: 'Add a change' }).boundingBox();
  const next = await page.getByLabel('To', { exact: true }).boundingBox();
  expect(next!.y - bottom!.y).toBeLessThan(120); // No hole in the form.
  await fill(page, { 'Amount in Kč': '96000' });
  await click(page, 'Back to Income');
  await answer(page, 'Save');
  await expect(row(page, 'Base pay')).toContainText(kc('96 000'));

  // The browser's back button, and a form opened from its address.
  await row(page, 'Base pay').click();
  await expect(page.getByRole('heading', { name: 'Base pay' })).toBeVisible();
  const address = page.url();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'New stream' })).toBeVisible();
  await page.goto(address);
  await expect(page.getByLabel('Amount in Kč')).toHaveValue('96\u00a0000');
  await click(page, 'Back to Income');
  await expect(page.getByRole('button', { name: 'New stream' })).toBeVisible();
  await expect(page.getByLabel('Amount in Kč')).toBeHidden();

  // The tab at the bottom also goes back to the list. A wider window shows both side by side.
  await row(page, 'Base pay').click();
  await page.getByRole('link', { name: 'Income' }).click();
  await expect(page.getByRole('button', { name: 'New stream' })).toBeVisible();
  await page.goto(address);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole('heading', { name: 'Income streams' })).toBeVisible();
  await click(page, 'Edit Northwind');
  await expect(page.getByRole('heading', { name: 'Edit stream' })).toBeVisible();
  await page.setViewportSize(PHONE);
  await click(page, 'Back to Income');

  await row(page, 'Base pay').click();
  await click(page, 'Remove');
  await click(page, 'Undo');
  await expect(row(page, 'Base pay')).toBeVisible();
});

test('without a connection nothing is lost: the form stays, and saving works once the server is back', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Office rental', amount: '8000' });

  await server.stop();
  await click(page, 'Add income or deduction');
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

test('says when a removal was not saved', async ({ tab: page, server }) => {
  await open(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Office rental', amount: '8000' });
  await row(page, 'Office rental').click();
  await server.stop();
  await click(page, 'Remove');
  await expect(page.getByText('This was not removed. There is no connection to the server.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Editing Office rental' })).toBeVisible();
});

test('opens by itself when the server comes back', async ({ tab: page, server }) => {
  // The page itself comes from the server, so only its data can be missing.
  let broken = true;
  await page.route('**/api/**', (route) => (broken ? route.abort() : route.continue()));
  await page.goto(`${server.url}/income`);
  await expect(page.getByText('There is no connection to the server.').first()).toBeVisible();
  broken = false;
  await expect(page.getByRole('button', { name: 'New stream' })).toBeVisible({ timeout: 15_000 });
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
  await expect(b!.getByText(`${kc('108 000')} a year`)).toBeVisible({ timeout: 15_000 });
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
  for (const name of ['Income', 'Invoices', 'Taxes', 'Spending', 'Investments', 'Settings', 'Overview']) {
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name: name === 'Income' ? 'Income streams' : name, exact: true })).toBeVisible();
    await expect(page.locator('[aria-current=page]')).toHaveAccessibleName(name);
  }
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(status(page)).toHaveText('Everything is saved');

  await page.setViewportSize(PHONE);
  for (const name of ['Income', 'Spending', 'Investments', 'Overview']) {
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(page.locator('[aria-current=page]')).toHaveText(name);
  }
  for (const name of ['Invoices', 'Taxes', 'Settings']) {
    await page.getByRole('button', { name: /^More/ }).click();
    await page.getByRole('link', { name: new RegExp(`^${name} `) }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: `More, now in ${name}` })).toHaveText(name);
  }
  // The menu closes without going anywhere.
  await page.getByRole('button', { name: /^More/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await page.getByRole('button', { name: /^More/ }).click();
  await click(page, 'Close menu');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
});

test('an unknown address says so', async ({ tab: page, server }) => {
  await page.goto(`${server.url}/nowhere`);
  await expect(page.getByRole('heading', { name: 'Nothing here' })).toBeVisible();
});

test('pressing another line while a form is saving opens it after that, without a question', async ({ tab: page, server }) => {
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
  await row(page, 'Office rental').click();
  await expect(page.getByText('Save your changes?')).toHaveCount(0);
  finish();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Office rental');
  await expect(row(page, 'Salary')).toBeVisible();
  await expect(page.getByText('Save your changes?')).toHaveCount(0);
});
