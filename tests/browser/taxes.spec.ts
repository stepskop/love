import { SETTINGS_ID } from '@love/core';
import type { Page } from '@playwright/test';

import type { TestServer } from '../server';
import { addItem, addStream, answer, click, expect, fill, form, open as openIncome, row, sampleYear, seed, test } from './fixtures';

// These run in the real current year, so the plan is for this year or, in December, the next one.
const now = new Date();
const year = now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
const PHONE = { width: 390, height: 844 };
const kc = (text: string) => `${text.replaceAll(' ', '\u00a0')}\u00a0Kč`;

/** Income of 1 200 000 Kč a year, and nothing chosen. */
async function withIncome(page: Page, server: TestServer) {
  await openIncome(page, server);
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Base pay', amount: '100000' });
}
/** The same, taxed with a preset from January. */
async function start(page: Page, server: TestServer, preset: string) {
  await withIncome(page, server);
  await page.goto(`${server.url}/taxes/presets`);
  await choice(page, preset).click();
  await click(page, 'Use this preset');
  await expect(page.getByRole('heading', { name: 'Taxes', exact: true })).toBeVisible();
  await expect(title(page, preset)).toBeVisible();
}
/** The name of the taxes, on their card. */
const title = (page: Page, name: string) => page.getByRole('heading', { name, exact: true }).filter({ visible: true });
/** A preset in the list. */
const choice = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) }).filter({ visible: true });
const limit = (page: Page) => row(page, 'Yearly income limit');

test('nothing is taxed until a preset is used, and taxes can end again', async ({ tab: page, server }) => {
  await withIncome(page, server);
  await seed(server, [{ kind: 'settings', id: SETTINGS_ID, fields: { start: { month: `${year}-01`, minor: 0 } } }]);
  await page.goto(server.url);
  await expect(page.getByText('No taxes are taken off your income.')).toBeVisible();
  await expect(page.getByText('After expenses', { exact: true })).toBeVisible();
  await page.goto(`${server.url}/taxes`);
  await expect(page.getByText(`In use. From January ${year}`)).toBeVisible();
  await expect(page.getByText(`You keep ${kc('100 000')} a month`)).toBeVisible();

  await page.getByRole('button', { name: /^Set up taxes/ }).click();
  await expect(page.getByRole('heading', { name: 'Presets for the Czech Republic' })).toBeVisible();
  await expect(choice(page, 'Paušální daň')).toContainText('9.7% of income');
  await expect(choice(page, 'No taxes')).toContainText('In use');
  await choice(page, 'Paušální výdaje').click();
  await expect(page.getByText('For freelancers who don’t want to keep receipts.')).toBeVisible();
  await click(page, 'Back to How are you taxed?');
  await choice(page, 'Paušální daň').click();
  await expect(page.getByText(`${kc('300 000')} below the limit`)).toBeVisible();
  const source = page.getByRole('link', { name: 'Finanční správa, paušální daň' });
  await expect(source).toHaveAttribute('href', /^https:\/\/financnisprava\.gov\.cz\//);
  await expect(source).toHaveAttribute('target', '_blank');
  const color = () => source.locator('> *').evaluate((node) => getComputedStyle(node).color);
  const plain = await color();
  await source.hover();
  expect(await color()).not.toBe(plain);
  expect((await source.boundingBox())!.height).toBeGreaterThanOrEqual(35);
  await page.getByLabel('Use it from').selectOption(`${year}-03`);
  await click(page, 'Use this preset');
  await expect(page.getByText(`From March ${year}`)).toBeVisible();
  await expect(page.getByText(`${kc('96 610')} for ${year}`, { exact: false })).toBeVisible(); // Ten months

  await click(page, 'Change how you’re taxed');
  await expect(choice(page, 'Paušální daň')).toContainText('In use');
  await expect(choice(page, 'No taxes')).not.toContainText('In use');
  await choice(page, 'No taxes').click();
  await page.getByLabel('Use it from').selectOption(`${year}-06`);
  await click(page, 'Stop counting taxes');
  // The page is about January, so these months come later, and are folded.
  await expect(page.getByText(`March to May ${year}`)).toBeVisible();
  await expect(row(page, 'Monthly payment')).toContainText(kc('9 661'));
  await expect(page.getByText(`${kc('28 983')} for ${year}`, { exact: false })).toBeVisible(); // Three months
  const none = page.getByText('What you enter under Incomes is counted as money you keep.');
  await expect(none).toBeVisible(); // Open, because it was just saved.
  await click(page, `Hide From June ${year}`);
  await expect(none).toHaveCount(0);
  await page.goto(server.url);
  await expect(page.getByText('After expenses', { exact: true })).toHaveCount(0);
});

test('the limit, the next payment, and expenses after tax', async ({ tab: page, server }) => {
  await start(page, server, 'Paušální daň');
  await expect(page.getByText(`${kc('300 000')} below the limit`)).toBeVisible();
  await expect(page.getByRole('img', { name: '80% of the limit' })).toBeVisible();
  await expect(page.getByText(`${kc('9 661')} a month`)).toBeVisible();
  await expect(page.getByText(`${kc('115 932')} for ${year}, 9.7% of income`)).toBeVisible();
  await expect(limit(page)).toContainText(`${kc('300 000')} left in ${year}`);
  await expect(row(page, 'Monthly payment')).toContainText(/Every month, next on 20 \w+/);

  await page.goto(`${server.url}/expenses`);
  await expect(page.getByText('Free to invest or save').locator('../..')).toContainText(kc('90 339'));

  await page.goto(`${server.url}/taxes`);
  await limit(page).click();
  await expect(page.getByRole('heading', { name: 'Edit taxes' })).toBeVisible();
  await fill(page, { 'Yearly income limit in Kč': 'a lot' });
  await click(page, 'Save');
  await expect(page.getByText('Enter a number, such as 1 500 000, or nothing')).toBeVisible();
  await fill(page, { 'Yearly income limit in Kč': '1 000 000' });
  await click(page, 'Save');
  await expect(page.getByText(`${kc('200 000')} over the limit`)).toBeVisible();
  await expect(limit(page)).toContainText(`${kc('200 000')} over in ${year}`);

  await click(page, 'Edit Paušální daň');
  await fill(page, { Name: '', 'Yearly income limit in Kč': '' });
  await click(page, 'Save');
  await expect(page.getByText('Enter a name')).toBeVisible();
  await fill(page, { Name: 'Flat' });
  await click(page, 'Save');
  await expect(title(page, 'Flat')).toBeVisible();
  await expect(limit(page)).toContainText('None');
  await expect(page.getByText('the limit', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toHaveCount(0); // Nothing to postpone for.
});

test('new rates start as a copy, and leave the months before alone', async ({ tab: page, server }) => {
  await start(page, server, 'Paušální daň');
  await click(page, 'New rates from a month');
  await expect(page.getByText('It starts as a copy of Paušální daň.', { exact: false })).toBeVisible();
  await expect(page.getByLabel('From', { exact: true })).toHaveValue(`${year + 1}-01`);
  await click(page, 'Add new rates');
  // It is open under the current ones, ready to be changed.
  await expect(row(page, 'Monthly payment')).toHaveCount(2);
  await expect(page.getByText(`January to December ${year}`)).toBeVisible();
  await row(page, 'Monthly payment').last().click();
  await fill(page, { 'Amount in Kč': '10 000' });
  await click(page, 'Save');
  await expect(row(page, 'Monthly payment').last()).toContainText(kc('10 000'));
  await expect(row(page, 'Monthly payment').last()).toContainText('Saved');
  await expect(row(page, 'Monthly payment').first()).toContainText(kc('9 661'));

  // The current ones open their own form, also while the others are unfolded.
  await row(page, 'Monthly payment').first().click();
  await expect(page.getByLabel('Amount in Kč')).toHaveValue(/^9.661$/);
  await click(page, 'Close');
  await expect(row(page, 'Monthly payment').first()).toBeVisible();

  // Two can't start in the same month.
  await expect(page.getByRole('button', { name: 'Edit Paušální daň' })).toHaveCount(2);
  await page.getByRole('button', { name: 'Edit Paušální daň' }).last().click();
  await page.getByLabel('From', { exact: true }).selectOption(`${year}-01`);
  await click(page, 'Save');
  await expect(page.getByRole('heading', { name: 'Edit taxes' })).toBeVisible();
  await page.getByLabel('From', { exact: true }).selectOption(`${year}-07`);
  await click(page, 'Save');
  await expect(page.getByText(`January to June ${year}`)).toBeVisible();
  await expect(page.getByText(`You keep in ${year}`)).toBeVisible();
  await expect(page.getByText(kc('1 082 034'), { exact: true }).first()).toBeVisible(); // Six months of each

  await page.getByRole('button', { name: 'Edit Paušální daň' }).last().click();
  await click(page, 'Remove these taxes');
  await expect(row(page, 'Monthly payment')).toHaveCount(1);
  await expect(page.getByText('Other months')).toHaveCount(0);
  await click(page, 'Undo');
  await expect(page.getByText('Other months')).toBeVisible();
});

test('a formula with a mistake is not saved, and a shared value is renamed everywhere', async ({ tab: page, server }) => {
  await start(page, server, 'Paušální výdaje');
  await expect(limit(page)).toContainText('You can set one');
  const formula = page.getByLabel('Formula', { exact: true });
  await expect(page.getByText(`1 May ${year + 1}`).first()).toBeVisible();
  await row(page, 'Income tax').click();
  await formula.fill('profits * 15%');
  await expect(page.getByText('Income tax: Unknown name: profits.')).toBeVisible();
  await click(page, 'Save');
  await click(page, 'Close');
  await answer(page, 'Save');
  await expect(form(page, 'Income tax')).toBeVisible(); // It can't be saved.
  await formula.fill('');
  await click(page, 'Insert profit');
  await formula.press('End');
  await formula.pressSequentially(' * 10%');
  await expect(page.getByText(kc('48 000'))).toBeVisible(); // 10% of 40% of 1 200 000
  await click(page, 'Save');
  await expect(row(page, 'Income tax')).toContainText(kc('48 000'));

  await expect(row(page, 'Income tax')).toContainText('Saved');
  await expect(formula).toHaveCount(0);
  await row(page, 'Income tax').click();
  await formula.fill('profit * 15%');
  await click(page, 'Close');
  await answer(page, 'Discard changes');
  await row(page, 'profit').click();
  await click(page, 'Remove profit');
  await expect(page.getByText('A formula uses this value. Income tax: Unknown name: profit.')).toBeVisible();
  await fill(page, { 'Name in formulas': 'base' });
  await click(page, 'Save');
  await expect(page.getByLabel('Name in formulas')).toHaveCount(0);
  await row(page, 'Income tax').click();
  await expect(formula).toHaveValue('base * 10%');
});

test('on a wide screen the year is beside the taxes, and a form is over both', async ({ tab: page, server }) => {
  await start(page, server, 'Paušální daň');
  await expect(page.getByText(kc('1 084 068'), { exact: true })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'You keep, share of income' })).toHaveAttribute('aria-valuenow', '90');

  await row(page, 'Monthly payment').click();
  await expect(form(page, 'Monthly payment')).toBeVisible();
  await expect(page.getByText(`You keep in ${year}`)).toBeVisible();
  await click(page, 'Close');
  await click(page, 'Add shared value');
  await expect(page.getByRole('heading', { name: 'New shared value' })).toBeVisible();
  await expect(row(page, 'Monthly payment')).toBeVisible();
  await page.goto(`${server.url}/taxes/tax-gone`);
  await expect(page.getByText('This was removed, maybe on another device.')).toBeVisible();
});

test('your own rules start from nothing, and can be removed', async ({ tab: page, server }) => {
  await withIncome(page, server);
  await page.goto(`${server.url}/taxes/presets`);
  await choice(page, 'Your own rules').click();
  await click(page, 'Use these rules');
  await expect(page.getByText('Enter a name')).toBeVisible();
  await fill(page, { Name: 'DPP' });
  await click(page, 'Use these rules');
  await expect(title(page, 'DPP')).toBeVisible();

  await click(page, 'Add tax');
  await fill(page, { Name: 'Srážková daň' });
  await click(page, 'Formula');
  await page.getByLabel('Formula', { exact: true }).fill('income * 15%');
  await page.getByRole('checkbox', { name: 'Taken before I’m paid' }).click();
  await click(page, 'Save');
  await expect(row(page, 'Srážková daň')).toContainText(kc('15 000'));
  await expect(page.getByText('15.0% of income')).toBeVisible();
  await expect(row(page, 'Srážková daň')).toContainText('taken before you’re paid');
  await row(page, 'Srážková daň').click();
  await click(page, 'Remove Srážková daň');
  await expect(row(page, 'Srážková daň')).toHaveCount(0);

  await click(page, 'Change how you’re taxed');
  await expect(choice(page, 'Your own rules')).toContainText('In use');
  await click(page, 'Back to Taxes');
  await click(page, 'Edit DPP');
  await click(page, 'Remove these taxes');
  await expect(page.getByRole('button', { name: /^Set up taxes/ })).toBeVisible();
  await click(page, 'Undo');
  await expect(title(page, 'DPP')).toBeVisible();
});

test('on a phone a preset opens on its own screen', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await page.goto(`${server.url}/taxes/presets`);
  await choice(page, 'Paušální výdaje').click();
  await expect(page.getByRole('heading', { name: 'Paušální výdaje' })).toBeVisible();
  await expect(page.getByText('Add your income to see how much of it you keep.')).toBeVisible();
  await page.reload();
  await click(page, 'Back to How are you taxed?');
  await choice(page, 'Paušální výdaje').click();
  await click(page, 'Use this preset');
  await expect(page.getByRole('heading', { name: 'Taxes', exact: true })).toBeVisible();
  await expect(title(page, 'Paušální výdaje')).toBeVisible();
});

test('on a phone a form is over the page, and the other months stay open after it', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await start(page, server, 'Paušální výdaje');
  await row(page, 'Social insurance').click();
  await expect(form(page, 'Social insurance')).toBeVisible();
  await page.reload();
  await fill(page, { Name: 'Sociální' });
  await click(page, 'Save');
  await expect(row(page, 'Sociální')).toBeVisible();

  await click(page, 'New rates from a month');
  await click(page, 'Add new rates');
  await expect(row(page, 'Health insurance')).toHaveCount(2);
  await row(page, 'Health insurance').last().click();
  await expect(form(page, 'Health insurance')).toBeVisible();
  await click(page, 'Back to Taxes');
  await expect(row(page, 'Health insurance')).toHaveCount(2);
});

test('without a connection a preset is not used, and says so', async ({ tab: page, server }) => {
  await page.goto(`${server.url}/taxes/presets`);
  await page.getByRole('button', { name: /^Employee/ }).click();
  await server.stop();
  await click(page, 'Use this preset');
  await expect(page.getByText('This was not saved. There is no connection to the server.')).toBeVisible();
  await server.start();
  await click(page, 'Use this preset');
  await expect(title(page, 'Employee')).toBeVisible();
  await expect(row(page, 'Income tax')).toContainText('Every month, taken before you’re paid');
});

test('a month of income is postponed, in part and back', async ({ tab: page, server }) => {
  await start(page, server, 'Paušální daň');
  const tick = (month: string) => page.getByRole('checkbox', { name: `Postpone Northwind, ${month}` });
  const line = (month: string) => page.getByRole('button', { name: new RegExp(`^Edit Northwind, ${month}`) });
  await expect(page.getByRole('checkbox')).toHaveCount(3);
  await tick('December').click();
  await expect(tick('December')).toBeChecked();
  await expect(page.getByText(`${kc('400 000')} below the limit`)).toBeVisible();
  await expect(page.getByText(`${kc('100 000')} postponed to a later year`)).toBeVisible();
  await expect(line('December')).toContainText(`Paid in January ${year + 1}`);

  await line('December').click();
  const window = form(page, 'Northwind, December');
  await expect(window).toBeVisible();
  await expect(window.getByLabel('Paid in')).toHaveValue(`${year + 1}-01`);
  await fill(page, { 'Base pay, how much in Kč': '0' });
  await expect(window.getByText('Enter a number above 0')).toBeVisible();
  await expect(window.getByText('the limit')).toHaveCount(0);
  await fill(page, { 'Base pay, how much in Kč': '30 000' });
  await expect(window.getByText(`${kc('330 000')} below the limit`)).toBeVisible(); // Before it is saved.
  await click(page, 'Close');
  await answer(page, 'Keep editing');
  await click(page, 'Save');
  await expect(window).toHaveCount(0);
  await expect(page.getByText(`${kc('330 000')} below the limit`)).toBeVisible();
  await expect(tick('December')).toHaveAttribute('aria-checked', 'mixed');
  await expect(line('December')).toContainText(`${kc('30 000')} to January ${year + 1}`);

  // Moving inside the year doesn't help with the limit.
  await click(page, 'Show earlier months');
  await expect(page.getByRole('checkbox')).toHaveCount(12);
  await line('March').click();
  await page.getByLabel('Paid in').selectOption(`${year}-05`);
  await expect(form(page, 'Northwind, March').getByText(`${kc('330 000')} below the limit`)).toBeVisible();
  await click(page, 'Save');
  await expect(form(page, 'Northwind, March')).toHaveCount(0);
  await expect(page).toHaveURL(/\/taxes(\?|$)/); // A moment after the form is gone. Its address would open it again after the reload.
  await expect(line('March')).toContainText(`Paid in May ${year}`);
  await expect(page.getByText(`${kc('330 000')} below the limit`)).toBeVisible();

  await page.reload();
  await expect(page.getByRole('checkbox')).toHaveCount(4); // The postponed one isn't folded.
  await expect(tick('December')).toHaveAttribute('aria-checked', 'mixed');
  await tick('December').press('Space'); // From a part to all of it.
  await expect(page.getByText(`${kc('400 000')} below the limit`)).toBeVisible();
  await line('December').click();
  await click(page, 'Don’t postpone it');
  await expect(window).toHaveCount(0);
  await expect(page.getByText(`${kc('300 000')} below the limit`)).toBeVisible();
  await expect(tick('December')).not.toBeChecked();
});

test('an invoice with several items is one line, and the form has each of them', async ({ tab: page, server }) => {
  await seed(server, sampleYear(year));
  await page.goto(`${server.url}/taxes`);
  const october = page.getByRole('button', { name: /^Edit Northwind, October/ });
  await expect(october).toContainText(`${kc('28 500')} to January ${year + 1}`);
  await expect(october).toContainText(kc('131 500'));
  await october.click();
  const window = form(page, 'Northwind, October');
  await expect(window.getByRole('checkbox')).toHaveCount(3);
  await expect(window.getByRole('checkbox', { checked: true })).toHaveCount(1);
  await expect(window.getByText(`${kc('17 500')} below the limit`)).toBeVisible();
  await window.getByRole('checkbox', { checked: true }).click();
  await expect(window.getByText(`${kc('11 000')} over the limit`)).toBeVisible();
  await window.getByRole('checkbox').first().click();
  await click(page, 'Save');
  await expect(october).toContainText(`${kc('95 000')} to January ${year + 1}`);
});

test('an invoice that is gone says so', async ({ tab: page, server }) => {
  await start(page, server, 'Paušální daň');
  await page.goto(`${server.url}/taxes/postpone-${year}-10-nothing`);
  await expect(page.getByText('Not here any more')).toBeVisible();
});

test('on a phone everything of a postponed month fits', async ({ tab: page, server }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await start(page, server, 'Paušální daň');
  const right = () => page.evaluate(() => Math.max(...[...document.querySelectorAll('*')].map((one) => one.getBoundingClientRect().right)));
  await page.getByRole('checkbox').last().click();
  await expect(page.getByText(`Paid in January ${year + 1}`)).toBeVisible();
  expect(await right()).toBeLessThanOrEqual(320);
  await page.getByRole('button', { name: /^Edit Northwind, December/ }).click();
  await expect(page.getByLabel('Base pay, how much in Kč')).toBeVisible();
  expect(await right()).toBeLessThanOrEqual(320);
});
