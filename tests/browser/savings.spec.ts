import { randomBytes } from 'node:crypto';

import { uuidv7, type Edit } from '@love/core';
import type { Locator, Page } from '@playwright/test';

import type { TestServer } from '../server';
import { answer, click, expect, fill, form, sampleYear, seed, test } from './fixtures';

// These run in the real current year, so the plan is for this year or, in December, the next one.
const now = new Date();
const year = now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
const month = (ahead: number) => {
  const date = new Date(Date.UTC(now.getFullYear(), now.getMonth() + ahead, 1));
  return { value: date.toISOString().slice(0, 7), name: date.toLocaleString('en', { month: 'long', timeZone: 'UTC' }), year: date.getUTCFullYear() };
};
const kc = (text: string) => `${text.replaceAll(' ', '\u00a0')}\u00a0Kč`;

async function open(page: Page, server: TestServer, more: Edit[] = []) {
  await seed(server, [...sampleYear(year), ...more]);
  await page.goto(server.url);
  await expect(page.getByText('Free money at the end of').first()).toBeVisible({ timeout: 15_000 });
}
/** In the order in which they were made. */
const [A, B, C, D, E, F] = Array.from({ length: 6 }, (_, at) => uuidv7(Date.now() + at, randomBytes(10))) as [string, string, string, string, string, string];
const savings = (id: string, name: string, opening: number, goal = 0): Edit => ({ kind: 'savings', id, fields: { name, currency: 'CZK', opening: opening * 100, goal: goal * 100 } });
const move = (id: string, savingsId: string, month: string, amount: number): Edit => ({ kind: 'savings_move', id, fields: { savingsId, month, minor: amount * 100, fromFreeMoney: true } });
const item = (page: Page | Locator, name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) });
const column = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}, (projected )?free money`) });

test('savings are added, and money moves from and to free money', async ({ tab: page, server }) => {
  await open(page, server);
  await expect(page.getByText('Nothing put aside yet. What you add here is not counted in free money.')).toBeVisible();
  await expect(page.getByText('Put into savings')).toHaveCount(0);
  await click(page, 'New savings');
  const added = form(page, 'New savings');
  await click(page, 'Add');
  await expect(added.getByText('Enter a name')).toBeVisible();
  await fill(page, { Name: 'New car', 'Already saved, in Kč': '18 000', 'Goal in Kč (optional)': '90 000' });
  await added.getByRole('button', { name: 'Monthly' }).click();
  await expect(added.getByLabel('From', { exact: true })).toHaveValue(month(1).value);
  await expect(added.getByLabel('To', { exact: true }).locator('option:checked')).toHaveText('When the goal is reached');
  await fill(page, { 'Amount in Kč': '3 000' });
  // 24 times, from the next month.
  const done = `${month(24).name} ${month(24).year}`;
  await expect(added.getByText(`Free money goes down by ${kc('3 000')} every month. You reach the goal in ${done}.`)).toBeVisible();
  await click(page, 'Close');
  await answer(page, 'Keep editing');
  await click(page, 'Add');
  await expect(added).toHaveCount(0);
  await expect(item(page, 'New car')).toContainText(kc('18 000'));
  await expect(page.getByText(`${kc('72 000')} to go, until ${done}`)).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'New car, of the goal' })).toHaveAttribute('aria-valuenow', '20');
  await expect(page.getByText(/^After taxes, expenses and savings/)).toBeVisible();

  // One time, in this month.
  const inForm = form(page, 'New car');
  await item(page, 'New car').click();
  await expect(inForm.getByText(`It moves from or to your free money in ${month(0).name}.`)).toBeVisible();
  await inForm.getByLabel('Amount in Kč').first().fill('−20 000');
  await expect(inForm.getByRole('alert')).toHaveText(`There is only ${kc('18 000')} to take out.`);
  await inForm.getByLabel('Amount in Kč').first().fill('+2 000');
  await expect(inForm.getByText(`Free money in ${month(0).name} goes down by ${kc('2 000')}. ${kc('20 000')} saved.`)).toBeVisible();
  await click(page, 'Save');
  await expect(item(page, 'New car')).toContainText(kc('20 000'));
  await click(page, 'Next 6 months');
  await column(page, now.getMonth() === 11 ? 'January' : month(0).name).click();
  if (now.getMonth() !== 11) await expect(page.getByText('Put into savings').locator('../..')).toContainText(kc('−2 000'));
  await page.reload();
  await expect(item(page, 'New car')).toContainText(kc('20 000'));

  // Interest leaves free money as it is.
  await item(page, 'New car').click();
  await inForm.getByRole('button', { name: 'Set the amount' }).click();
  await expect(inForm.getByLabel('Saved now, in Kč')).toHaveValue('20\u00a0000');
  await fill(page, { 'Saved now, in Kč': '20 150' });
  await click(page, 'Save');
  await expect(item(page, 'New car')).toContainText(kc('20 150'));
});

test('the list has all savings, and closing a form goes back to it', async ({ tab: page, server }) => {
  await open(page, server, [savings(A, 'Emergency fund', 120_000, 120_000), savings(B, 'Trip', 5_000), savings(C, 'Bike', 1_000), savings(D, 'Piano', 2_000)]);
  await expect(page.getByText(kc('128 000'), { exact: true })).toBeVisible();
  await expect(page.getByText('Goal reached')).toBeVisible();
  await expect(item(page, 'Piano')).toHaveCount(0);
  await click(page, 'View all savings');
  const list = form(page, 'Savings');
  await item(list, 'Piano').click();
  await expect(form(page, 'Piano')).toBeVisible();
  await expect(list).toHaveCount(0);
  await fill(page, { Name: 'Grand piano' });
  await click(page, 'Save');
  await item(list, 'Grand piano').click();
  await click(page, 'Close');
  await list.getByRole('button', { name: 'New savings' }).click();
  await click(page, 'Close');

  // "Undo" is on the page.
  await item(list, 'Trip').click();
  await click(page, 'Remove these savings');
  await expect(list).toHaveCount(0);
  await expect(page.getByText('Trip was removed.')).toBeVisible();
  await expect(page.getByText(kc('123 000'), { exact: true })).toBeVisible();
  await click(page, 'Undo');
  await expect(page.getByText(kc('128 000'), { exact: true })).toBeVisible();
});

test('an earlier payment is changed, removed and brought back', async ({ tab: page, server }) => {
  await open(page, server, [savings(A, 'Car', 0), move(B, A, month(0).value, 12_000), move(C, A, month(0).value, -2_000), move(D, A, month(1).value, -8_000)]);
  const car = form(page, 'New car');
  const list = form(page, 'Payments');
  await item(page, 'Car').click();
  // What isn't saved is asked about before the list opens.
  await fill(page, { Name: 'New car' });
  await click(page, 'Earlier payments (3)');
  await answer(page, 'Keep editing');
  await click(page, 'Earlier payments (3)');
  await answer(page, 'Save');
  await expect(car).toHaveCount(0);
  const name = (ahead: number) => `${month(ahead).name} ${month(ahead).year}`;
  const title = (ahead: number) => `Payment in ${month(ahead).year === month(0).year ? month(ahead).name : name(ahead)}`;
  await expect(list.getByRole('button', { name: new RegExp(`^${month(0).name}|^${month(1).name}`) })).toHaveText([/−8/, /−2/, /\+12/]);

  const last = list.getByRole('button', { name: new RegExp(`^${name(0)}.*Put in`) });
  await last.click();
  const payment = form(page, title(0));
  await click(page, 'Remove this payment');
  await expect(payment.getByText(`This was not removed. Then more is taken out in ${name(0)} than there is.`)).toBeVisible();
  await fill(page, { 'Amount in Kč': '9 999' });
  await expect(payment.getByText(`Then more is taken out in ${name(1)} than there is.`, { exact: true })).toBeVisible();
  await fill(page, { 'Amount in Kč': '15 000' });
  await expect(payment.getByText(`Free money changes from ${month(0).name} on. ${kc('13 000')} saved.`)).toBeVisible();
  await click(page, 'Save');
  await expect(last).toContainText(kc('+15 000'));
  await click(page, 'Close');
  await expect(car).toBeVisible();
  await click(page, 'Close');
  await expect(item(page, 'New car')).toContainText(kc('13 000'));

  await item(page, 'New car').click();
  await click(page, 'Earlier payments (3)');
  await list.getByRole('button', { name: new RegExp(`^${name(0)}.*Taken out`) }).click();
  await click(page, 'Remove this payment');
  await expect(page.getByText(`${title(0)} was removed.`)).toBeVisible();
  await expect(item(page, 'New car')).toContainText(kc('15 000'));
  await click(page, 'Undo');
  await expect(item(page, 'New car')).toContainText(kc('13 000'));
});

test('the list of a month has only what its chart has, and the correction and the total never move', async ({ tab: page, server }) => {
  test.slow();
  await open(page, server, [savings(A, 'Emergency fund', 50_000), move(E, A, `${year}-03`, 20_000), move(F, A, `${year}-04`, -1_234_567 / 100)]);
  for (const width of [1280, 1194, 1000, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(column(page, 'January')).toBeVisible();
    const places = new Set<string>();
    const measure = async () => {
      const from = (await page.getByRole('heading', { level: 1 }).boundingBox())!.y;
      const parts = [page.getByText('Correction', { exact: true }), page.getByText(/^(Added to|Taken from) free money$/), page.getByText(/^One-time expenses (in|from) /), page.getByRole('button', { name: 'View all savings' })];
      places.add((await Promise.all(parts.map(async (one) => Math.round((await one.boundingBox())!.y - from)))).join(' '));
      if (width === 390) return;
      // At the bottom of its card, also when the chart beside it is taller.
      const bottom = async (one: Locator) => one.boundingBox().then((box) => box!.y + box!.height);
      const total = page.getByText(/^(Stays with you after|More goes out than|Projected from your|Counted back from)/).last();
      expect(await bottom(total)).toBeGreaterThan((await bottom(page.getByRole('button', { name: `All of ${year}` }))) - 2);
    };
    const shown = (name: string) => page.getByText(name, { exact: true }).locator('xpath=ancestor::*[@aria-hidden="true"]');
    for (const name of ['January', 'March', 'April', 'July', 'October', 'December']) {
      await column(page, name).click();
      await measure();
      await expect(shown(name === 'January' ? 'Put into savings' : 'Correction')).toHaveCount(name === 'January' ? 1 : 0);
    }
    await column(page, 'March').click();
    await expect(shown('Put into savings')).toHaveCount(0);
    await column(page, 'April').click();
    await expect(page.getByText('Taken out of savings')).toBeVisible();
    for (const range of ['Last 12 months', 'Next 6 months', 'Next 5 years', `All of ${year}`]) {
      await click(page, range);
      await measure();
    }
    expect([...places]).toHaveLength(1);
  }
});
