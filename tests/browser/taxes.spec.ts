import type { Page } from '@playwright/test';

import type { TestServer } from '../server';
import { addItem, addStream, answer, click, expect, fill, open as openIncome, row, test } from './fixtures';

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
  await expect(inUse(page)).toBeVisible();
  await page.goto(`${server.url}/taxes`);
  await expect(page.getByText(`${year} income`)).toBeVisible();
}
/** The Taxes screen under this one can say it too. */
const inUse = (page: Page) => page.getByText(`In use. From January ${year}`).filter({ visible: true });
/** A preset in the list. */
const choice = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) }).filter({ visible: true });
/** Without the screens under this one. */
const shown = (page: Page, name: string) => card(page, name).filter({ visible: true });
/** Adds a preset to the setups, without using it. */
async function copy(page: Page, preset: string) {
  await click(page, 'New setup');
  await page.getByLabel('Copy from').selectOption({ label: `${preset}, as it comes with Love` });
  await click(page, 'Add setup');
  await expect(page.getByRole('heading', { name: preset })).toBeVisible();
}
const card = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}.*You keep`) });

test('nothing is taxed until a preset is used, and taxes can end again', async ({ tab: page, server }) => {
  await withIncome(page, server);
  await page.goto(server.url);
  await expect(page.getByText('No taxes are taken off your income.')).toBeVisible();
  await expect(page.getByText('After spending', { exact: true })).toBeVisible();
  await page.goto(`${server.url}/taxes`);
  await expect(inUse(page)).toBeVisible();
  await expect(page.getByText('Nothing to pay.')).toBeVisible();
  await expect(page.getByText(`You keep ${kc('100 000')} a month`)).toBeVisible();

  await page.getByRole('button', { name: /^Set up taxes/ }).click();
  await expect(page.getByRole('heading', { name: 'Presets for the Czech Republic' })).toBeVisible();
  await expect(choice(page, 'Paušální daň')).toContainText('9.7% of income');
  await choice(page, 'Paušální výdaje').click();
  await expect(page.getByText('For freelancers who don’t want to keep receipts.')).toBeVisible();
  await click(page, 'Back to How are you taxed?');
  await choice(page, 'Paušální daň').click();
  await expect(page.getByText(`${kc('300 000')} below the limit`)).toBeVisible();
  const source = page.getByRole('link', { name: 'Finanční správa, paušální daň' });
  await expect(source).toHaveAttribute('href', /^https:\/\/financnisprava\.gov\.cz\//);
  await expect(source).toHaveAttribute('target', '_blank');
  expect((await source.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByLabel('Use it from').selectOption(`${year}-03`);
  await click(page, 'Use this preset');
  await expect(page.getByText(`In use. From March ${year}`)).toBeVisible();
  await expect(shown(page, 'Paušální daň')).toContainText('Your setup');
  await expect(shown(page, 'Employee')).toHaveCount(0); // Only what the user has.
  await click(page, 'Browse presets');
  await expect(choice(page, 'Paušální daň')).toContainText('In your setups');
  await click(page, 'Back to Tax setups');

  await shown(page, 'No taxes').click();
  await expect(page.getByText(`In use. January ${year} to February ${year}`)).toBeVisible();
  await click(page, 'Use this setup');
  await page.getByLabel('From').selectOption(`${year}-06`);
  await page.getByRole('button', { name: 'Use this setup' }).click();
  await expect(page.getByText(`In use. January ${year} to February ${year}, from June ${year}`)).toBeVisible();
  await click(page, 'Back to Taxes');
  await expect(page.getByText(`${kc('28 983')} for ${year}`)).toBeVisible(); // Three months
});

test('the limit, the next payments, and spending after tax', async ({ tab: page, server }) => {
  await start(page, server, 'Paušální daň');
  await expect(page.getByText(`${kc('300 000')} below the limit`)).toBeVisible();
  await expect(page.getByRole('img', { name: '80% of the limit' })).toBeVisible();
  await expect(page.getByText(`${kc('9 661')} a month`)).toBeVisible();
  await expect(page.getByText(`${kc('115 932')} for ${year}`)).toBeVisible();
  await expect(page.getByText(/^20 \w+( \d+)?$/)).toHaveCount(3);

  await page.goto(`${server.url}/spending`);
  await expect(page.getByText('Average income after tax').locator('..')).toContainText(kc('90 339'));
  await expect(page.getByText('Free to invest or save').locator('..')).toContainText(kc('90 339'));

  await page.goto(`${server.url}/taxes`);
  await click(page, 'Compare tax setups');
  await click(page, 'Edit setup');
  await fill(page, { 'Yearly income limit in Kč': '1 000 000' });
  await click(page, 'Save');
  await expect(page.getByRole('button', { name: 'Edit setup' })).toBeVisible(); // Saved, and the form is closed.
  await click(page, 'Back to Taxes');
  await expect(page.getByText(`${kc('200 000')} over the limit`)).toBeVisible();
});

test('setups are compared, and another one is used from a month on', async ({ tab: page, server }) => {
  await start(page, server, 'Paušální daň');
  await click(page, 'Compare tax setups');
  await expect(card(page, 'Paušální daň')).toContainText('In use');
  await expect(card(page, 'Paušální daň')).toContainText('9.7% of income');
  await copy(page, 'Employee');
  await expect(page.getByText('Not in use')).toBeVisible();
  await click(page, 'Use this setup');
  await page.getByLabel('From').selectOption(`${year}-07`);
  await page.getByRole('button', { name: 'Use this setup' }).last().click();
  await expect(page.getByText(`In use. From July ${year}`)).toBeVisible();
  await card(page, 'Paušální daň').click();
  await expect(page.getByText(`In use. January ${year} to June ${year}`)).toBeVisible();
  await click(page, 'Edit setup');
  await expect(page.getByText('This setup is in use, so it can’t be removed.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove this setup' })).toHaveCount(0);
});

test('a formula with a mistake is not saved, and a shared value is renamed everywhere', async ({ tab: page, server }) => {
  await start(page, server, 'Paušální výdaje');
  await expect(page.getByText('This tax setup has no yearly limit.')).toBeVisible();
  await expect(page.getByText('Health insurance')).toBeVisible(); // Named, because several are paid.
  await click(page, 'Compare tax setups');
  const formula = page.getByLabel('Formula', { exact: true });
  await expect(page.getByText(`1 May ${year + 1}`).last()).toBeVisible();
  await row(page, 'Income tax').click();
  await formula.fill('profits * 15%');
  await expect(page.getByText('Income tax: Unknown name: profits.')).toBeVisible();
  await click(page, 'Save');
  await card(page, 'No taxes').click();
  await answer(page, 'Save');
  await expect(page.getByRole('heading', { name: 'Editing Income tax' })).toBeVisible(); // It can't be saved.
  await formula.fill('');
  await click(page, 'Insert profit');
  await formula.press('End');
  await formula.pressSequentially(' * 10%');
  await expect(page.getByText(kc('48 000'))).toBeVisible(); // 10% of 40% of 1 200 000
  await click(page, 'Save');
  await expect(row(page, 'Income tax')).toContainText(`${kc('48 000')} for ${year}`);

  await expect(row(page, 'Income tax')).toContainText('Saved');
  await expect(formula).toHaveCount(0);
  await row(page, 'Income tax').click();
  await formula.fill('profit * 15%');
  await row(page, 'profit').click();
  await answer(page, 'Discard changes');
  await click(page, 'Remove this value');
  await expect(page.getByText('A formula uses this value. Income tax: Unknown name: profit.')).toBeVisible();
  await fill(page, { 'Name in formulas': 'base' });
  await click(page, 'Save');
  await row(page, 'Income tax').click();
  await expect(formula).toHaveValue('base * 10%');
});

test('on a wide screen a setup says what is kept, and a form takes the place of its line', async ({ tab: page, server }) => {
  await start(page, server, 'Paušální daň');
  await click(page, 'Compare tax setups');
  await expect(page.getByText('Every month, day 20').locator('..')).toContainText(kc('9 661'));
  await expect(page.getByText(kc('1 084 068'), { exact: true })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'You keep, share of income' })).toHaveAttribute('aria-valuenow', '90');

  await row(page, 'Monthly payment').click();
  await expect(row(page, 'Monthly payment')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Editing Monthly payment' })).toBeVisible();
  await expect(page.getByText(`You keep in ${year}`)).toBeVisible();
  await click(page, 'Add value');
  await expect(page.getByRole('heading', { name: 'New shared value' })).toBeVisible();
  await expect(row(page, 'Monthly payment')).toBeVisible();
  await page.goto(`${server.url}/taxes/setups?open=tax-gone`);
  await expect(page.getByText('This was removed, maybe on another device.')).toBeVisible();
});

test('a tax and a setup can be added and removed', async ({ tab: page, server }) => {
  await start(page, server, 'Paušální daň');
  await click(page, 'Compare tax setups');
  await click(page, 'New setup');
  await page.getByLabel('Copy from').selectOption({ label: 'Nothing, I’ll add the taxes' });
  await click(page, 'Add setup');
  await expect(page.getByText('Enter a name')).toBeVisible();
  await fill(page, { 'Setup name': 'DPP' });
  await click(page, 'Add setup');
  await expect(page.getByRole('heading', { name: 'DPP' })).toBeVisible();

  await click(page, 'Add tax');
  await fill(page, { Name: 'Srážková daň' });
  await click(page, 'Formula');
  await page.getByLabel('Formula', { exact: true }).fill('income * 15%');
  await page.getByRole('checkbox', { name: 'Taken before I’m paid' }).click();
  await click(page, 'Save');
  await expect(row(page, 'Srážková daň')).toContainText(kc('180 000'));
  await expect(card(page, 'DPP')).toContainText('15.0% of income');
  await row(page, 'Srážková daň').click();
  await click(page, 'Remove this tax');
  await expect(row(page, 'Srážková daň')).toHaveCount(0);

  await click(page, 'Edit setup');
  await click(page, 'Remove this setup');
  await expect(card(page, 'DPP')).toHaveCount(0);
  await click(page, 'Undo');
  await expect(card(page, 'DPP')).toBeVisible();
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
  await expect(inUse(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tax setups' })).toBeVisible();
  await click(page, 'Back to Taxes');
  await expect(page.getByRole('heading', { name: 'Taxes', exact: true })).toBeVisible();
});

test('a setup can be made without a preset, and the same preset used twice', async ({ tab: page, server }) => {
  await start(page, server, 'Employee');
  await page.goto(`${server.url}/taxes/presets`);
  await choice(page, 'Your own setup').click();
  await expect(page.getByLabel('Copy from').locator('option:checked')).toHaveText('Nothing, I’ll add the taxes');
  await click(page, 'Cancel');
  await click(page, 'Browse presets');
  await expect(page.getByRole('heading', { name: 'How are you taxed?' })).toBeVisible();
  await choice(page, 'Employee').click();
  await click(page, 'Use this preset');
  await expect(shown(page, 'Employee 2')).toContainText('In use');
});

test('on a phone the chosen setup stays when a form is closed', async ({ tab: page, server }) => {
  await page.setViewportSize(PHONE);
  await start(page, server, 'Paušální daň');
  await click(page, 'Compare tax setups');
  await copy(page, 'Paušální výdaje');
  await row(page, 'Social insurance').click();
  await expect(page.getByRole('heading', { name: 'Social insurance' })).toBeVisible();
  await page.reload();
  await fill(page, { Name: 'Sociální' });
  await click(page, 'Save');
  await expect(row(page, 'Sociální')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Paušální výdaje' })).toBeVisible();
  await click(page, 'Back to Taxes');
  await expect(page.getByText('below the limit')).toBeVisible();
  await click(page, 'Back to More');
  await expect(page.getByRole('heading', { name: 'More' })).toBeVisible();
});

test('without a connection a preset is not used, and says so', async ({ tab: page, server }) => {
  await page.goto(`${server.url}/taxes/presets`);
  await page.getByRole('button', { name: /^Employee/ }).click();
  await server.stop();
  await click(page, 'Use this preset');
  await expect(page.getByText('This was not saved. There is no connection to the server.')).toBeVisible();
  await server.start();
  await click(page, 'Use this preset');
  await expect(inUse(page)).toBeVisible();
  await click(page, 'Back to Taxes');
  await expect(page.getByText('You have nothing to pay yourself in the next 18 months.')).toBeVisible();
});

test('a payment is postponed, in part and back', async ({ tab: page, server }) => {
  await start(page, server, 'Paušální daň');
  const pay = (month: string) => page.getByRole('checkbox', { name: `Northwind, Base pay, ${kc('100 000')}, planned for ${month}` });
  await expect(page.getByRole('checkbox')).toHaveCount(3);
  await pay('December').click();
  await expect(page.getByText(`${kc('400 000')} below the limit`)).toBeVisible();
  await expect(page.getByText(`${kc('100 000')} postponed to a later year`)).toBeVisible();
  await expect(page.getByLabel('To', { exact: true })).toHaveValue(`${year + 1}-01`);

  await fill(page, { 'Move, Kč': '0' });
  await expect(page.getByText('Enter a number above 0')).toBeVisible();
  await fill(page, { 'Move, Kč': '30 000' });
  await click(page, 'Cancel');
  await expect(page.getByLabel('Move, Kč')).toHaveValue('100\u00a0000');
  await fill(page, { 'Move, Kč': '30 000' });
  await click(page, 'Compare tax setups');
  await answer(page, 'Keep editing');
  await click(page, 'Save amount');
  await expect(page.getByText(`${kc('330 000')} below the limit`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save amount' })).toBeHidden();

  // Moving inside the year doesn't help with the limit.
  await click(page, 'Show earlier months (9)');
  await pay('March').click();
  await expect(page.getByLabel('To', { exact: true })).toHaveCount(2);
  await page.getByLabel('To', { exact: true }).first().selectOption(`${year}-05`);
  await expect(page.getByText(`${kc('330 000')} below the limit`)).toBeVisible();

  await page.reload();
  await expect(page.getByRole('checkbox')).toHaveCount(4); // The postponed one isn't folded.
  await expect(page.getByLabel('Move, Kč').last()).toHaveValue('30\u00a0000');
  await pay('December').click();
  await expect(page.getByText(`${kc('300 000')} below the limit`)).toBeVisible();
});

test('on a phone everything of a postponed payment fits', async ({ tab: page, server }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await start(page, server, 'Paušální daň');
  await page.getByRole('checkbox').last().click();
  await expect(page.getByLabel('Move, Kč')).toBeVisible();
  expect(await page.evaluate(() => Math.max(...[...document.querySelectorAll('*')].map((one) => one.getBoundingClientRect().right)))).toBeLessThanOrEqual(320);
});
