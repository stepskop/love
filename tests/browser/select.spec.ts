import type { Page } from '@playwright/test';

import type { TestServer } from '../server';
import { expect, form, row, sampleYear, seed, test } from './fixtures';

const now = new Date();
const year = now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);

/** The form of an income, whose first month is January. */
async function openForm(page: Page, server: TestServer) {
  await seed(server, sampleYear(year));
  await page.goto(`${server.url}/income`);
  await expect(row(page, 'Base pay')).toBeVisible({ timeout: 15_000 });
  await row(page, 'Base pay').click();
  return page.locator('select').first();
}
/** Chrome's list is drawn from the options themselves, the others get ours. */
const option = (page: Page, month: string) => page.getByRole('option', { name: `${month} ${year}`, exact: true }).and(page.locator('.love-list *, select:open *')).first();
/** What Firefox and Safari do, so that it is tested in Chrome too. */
const withoutBaseSelect = (page: Page) =>
  page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = ((...all: [string, string]) => all[1] !== 'base-select' && supports(...all)) as typeof CSS.supports;
  });

test('a dropdown opens in the page in every browser, because their own list flashes in dark mode', async ({ tab: page, server }) => {
  const from = await openForm(page, server);
  const field = (await from.boundingBox())!;
  await from.click();
  await expect(option(page, 'March')).toBeVisible();
  expect(await from.boundingBox()).toEqual(field);
  await option(page, 'March').click();
  await expect(option(page, 'March')).toHaveCount(0);
  await expect(from).toHaveValue(`${year}-03`);
});

test.describe('the list for Firefox and Safari', () => {
  test('works with the mouse', async ({ tab: page, server }) => {
    await withoutBaseSelect(page);
    const from = await openForm(page, server);
    const list = page.locator('.love-list');
    await from.click();
    await expect(list).toBeVisible();
    await expect(list.getByRole('option', { selected: true })).toHaveText(`January ${year}`);
    await expect(list.getByRole('option', { selected: true })).toBeInViewport({ ratio: 1 });
    // It is as wide as its field, and all of it is on the screen.
    const [box, field] = [(await list.boundingBox())!, (await from.boundingBox())!];
    expect(box.width).toBeCloseTo(field.width, 0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
    await from.click(); // Closes it again.
    await expect(list).toHaveCount(0);
    await from.click();
    await form(page, 'Base pay').getByRole('heading', { name: 'Base pay' }).click();
    await expect(list).toHaveCount(0);
    await expect(from).toHaveValue(`${year}-01`);
    await from.click();
    await list.getByText(`March ${year}`).click();
    await expect(from).toHaveValue(`${year}-03`);
    await expect(from).toBeFocused();
  });

  test('works with the keyboard', async ({ tab: page, server }) => {
    await withoutBaseSelect(page);
    const from = await openForm(page, server);
    const list = page.locator('.love-list');
    await from.focus();
    await page.keyboard.press('Space');
    await expect(list).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(list).toHaveCount(0);
    await expect(from).toHaveValue(`${year}-03`);
    await expect(from).toBeFocused();
    // Letters find an option, and Escape changes nothing.
    await page.keyboard.press('Space');
    await page.keyboard.type('jul');
    await expect(list.locator('[data-active]')).toHaveText(/^July/);
    await page.keyboard.press('Escape');
    await expect(list).toHaveCount(0);
    await expect(from).toHaveValue(`${year}-03`);
    await expect(form(page, 'Base pay')).toBeVisible();
  });
});
