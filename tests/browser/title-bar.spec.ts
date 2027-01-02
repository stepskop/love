// The desktop app on Windows, where the page draws the title bar of the window, and on the Mac, where it goes up under the buttons.
import type { Page } from '@playwright/test';

import { asDevice } from './desktop';
import { addStream, click, expect, fill, form, test } from './fixtures';

const TITLE_BAR = 48;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const bar = (page: Page) => page.getByTestId('top-nav').filter({ visible: true });

async function start(page: Page, url: string, size = { width: 1200, height: 700 }) {
  await page.setViewportSize(size);
  const device = await asDevice(page, { windows: true });
  await page.goto(url);
  await expect(button(page, 'Close window')).toBeVisible();
  await page.getByRole('button', { name: /^Only on this device/ }).click();
  return device;
}

test('the navigation is the title bar, with the buttons of the window', async ({ tab: page, server }) => {
  const device = await start(page, server.url);
  for (const name of ['Minimize', 'Maximize', 'Close window']) await button(page, name).click();
  await expect.poll(() => device.pressed).toEqual(['minimize', 'maximize', 'close']);

  // Windows has the mouse there, and says so.
  await page.mouse.move(600, 500);
  const color = () => button(page, 'Maximize').evaluate((one) => getComputedStyle(one).backgroundColor);
  const quiet = await color();
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('test-hovered', { detail: true })));
  await expect.poll(color).not.toBe(quiet);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('test-hovered', { detail: false })));
  await expect.poll(color).toBe(quiet);

  // In the corner, and in one line with the logo and Settings.
  const close = (await button(page, 'Close window').boundingBox())!;
  expect([close.x + close.width, close.y, close.height]).toEqual([1200, 0, TITLE_BAR]);
  const settings = (await bar(page).getByRole('link', { name: 'Settings' }).boundingBox())!;
  expect(settings.y + settings.height / 2).toBeCloseTo(TITLE_BAR / 2, 0);
  expect(settings.x + settings.width).toBeLessThan((await button(page, 'Minimize').boundingBox())!.x);
  const overview = (await bar(page).getByRole('link', { name: /^Overview/ }).boundingBox())!;
  expect(overview.y).toBeGreaterThanOrEqual(TITLE_BAR);

  // The tiles move up into it.
  await bar(page).getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
  await page.mouse.move(600, 500);
  await page.mouse.wheel(0, 300);
  await expect.poll(async () => (await bar(page).boundingBox())!.height).toBe(TITLE_BAR);
  const last = (await bar(page).getByRole('link', { name: /^Investments/ }).boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(TITLE_BAR);
  expect(last.x + last.width).toBeLessThan((await bar(page).getByRole('link', { name: 'Settings' }).boundingBox())!.x);
});

test('a form stays under the title bar, and the buttons of the window stay over the form', async ({ tab: page, server }) => {
  const device = await start(page, server.url, { width: 1000, height: 420 });
  await page.getByRole('link', { name: 'Incomes' }).click();
  await addStream(page, 'Northwind');
  await click(page, 'Add pay or deduction');
  const open = form(page, 'New pay or deduction');
  const cross = (await open.getByRole('button', { name: 'Close', exact: true }).boundingBox())!;
  expect(cross.y).toBeGreaterThanOrEqual(TITLE_BAR);
  await fill(page, { Name: 'Base pay' });
  await button(page, 'Minimize').click();
  await expect.poll(() => device.pressed).toEqual(['minimize']);
  // The form didn't notice.
  await expect(open.getByLabel('Name', { exact: true })).toBeFocused();
  await expect(open.getByLabel('Name', { exact: true })).toHaveValue('Base pay');
});

test('a narrow window has the title bar over the page', async ({ tab: page, server }) => {
  await start(page, server.url, { width: 420, height: 700 });
  await page.getByRole('link', { name: 'Incomes' }).click();
  await addStream(page, 'Northwind');
  const title = (await page.getByRole('heading', { level: 1, name: 'Incomes' }).boundingBox())!;
  expect(title.y).toBeGreaterThanOrEqual(TITLE_BAR);
  await click(page, 'Add pay or deduction');
  expect((await form(page, 'New pay or deduction').getByRole('button', { name: /^Back to/ }).boundingBox())!.y).toBeGreaterThanOrEqual(TITLE_BAR);
});

test('on the Mac, the navigation is beside the buttons of the window', async ({ tab: page, server }) => {
  const BUTTONS = 94;
  await page.setViewportSize({ width: 900, height: 500 });
  await asDevice(page, { mac: true });
  await page.goto(server.url);
  await page.getByRole('button', { name: /^Only on this device/ }).click();
  await bar(page).getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
  await expect(button(page, 'Close window')).toHaveCount(0);
  const middle = async (name: RegExp) => {
    const box = (await bar(page).getByRole('link', { name }).boundingBox())!;
    return box.y + box.height / 2;
  };
  expect(await middle(/^Settings/)).toBeCloseTo(TITLE_BAR / 2, 0);

  await page.mouse.move(450, 400);
  await page.mouse.wheel(0, 300);
  await expect.poll(async () => (await bar(page).boundingBox())!.height).toBe(TITLE_BAR);
  await expect.poll(() => middle(/^Overview/)).toBeCloseTo(TITLE_BAR / 2, 0);
  const [overview, last, settings] = await Promise.all([/^Overview/, /^Investments/, /^Settings/].map(async (name) => (await bar(page).getByRole('link', { name }).boundingBox())!));
  expect(overview!.x).toBeGreaterThan(BUTTONS);
  expect(last!.x + last!.width).toBeLessThan(settings!.x);

  // In a narrow window, they have a row of their own with the logo.
  await page.setViewportSize({ width: 420, height: 700 });
  const name = page.getByText('Love', { exact: true }).filter({ visible: true }).first();
  await expect.poll(async () => (await name.boundingBox())?.x ?? 0).toBeGreaterThan(BUTTONS);
  // Firefox keeps the page scrolled when the window gets narrow, so go back to its top first.
  await page.mouse.move(210, 400);
  await page.mouse.wheel(0, -1000);
  await expect.poll(async () => (await page.getByRole('heading', { name: 'Settings', level: 1 }).boundingBox())!.y).toBeGreaterThanOrEqual(TITLE_BAR);
});

test('other systems keep their own title bar', async ({ tab: page, server }) => {
  await asDevice(page);
  await page.goto(server.url);
  await page.getByRole('button', { name: /^Only on this device/ }).click();
  await expect(bar(page)).toBeVisible();
  await expect(button(page, 'Close window')).toHaveCount(0);
});
