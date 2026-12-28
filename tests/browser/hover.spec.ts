import type { Locator } from '@playwright/test';

import { expect, row, sampleYear, seed, test } from './fixtures';

const now = new Date();
const year = now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);

const shadow = (what: Locator) => what.evaluate((node) => getComputedStyle(node).boxShadow);
const color = (what: Locator) => what.evaluate((node) => getComputedStyle(node).color);

test('what can be pressed changes under the mouse, and changes back', async ({ tab: page, server }) => {
  await seed(server, sampleYear(year));
  await page.goto(`${server.url}/income`);
  const line = row(page, 'Base pay');
  await expect(line).toBeVisible({ timeout: 15_000 });

  for (const what of [page.getByRole('button', { name: 'New stream' }), page.getByRole('link', { name: 'Taxes' }), page.getByRole('link', { name: 'Settings' })]) {
    expect(await shadow(what)).toBe('none');
    await what.hover();
    expect(await shadow(what)).not.toBe('none');
    await page.mouse.move(0, 0);
    expect(await shadow(what)).toBe('none');
  }
  // The current place doesn't open anything.
  const here = page.getByRole('link', { name: 'Income' });
  await here.hover();
  expect(await shadow(here)).toBe('none');

  const edit = line.getByText('Edit');
  const blue = await color(edit);
  await line.hover();
  expect(await shadow(line)).not.toBe('none');
  expect(await color(edit)).not.toBe(blue);

  await line.click();
  const list = page.getByLabel('From', { exact: true }).first();
  await list.hover();
  expect(await shadow(list)).not.toBe('none');
  await expect(page.getByRole('button', { name: 'Monthly', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const other = page.getByRole('button', { name: 'Once', exact: true });
  await other.hover();
  expect(await shadow(other)).not.toBe('none');
  await other.click();
  expect(await shadow(other)).toBe('none'); // It is on now.
});

test('a finger leaves nothing behind', async ({ browser, server }) => {
  await seed(server, sampleYear(year));
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${server.url}/income`);
  await expect(row(page, 'Base pay')).toBeVisible({ timeout: 15_000 });
  await row(page, 'Base pay').tap();
  const once = page.getByRole('button', { name: 'Once', exact: true });
  const monthly = page.getByRole('button', { name: 'Monthly', exact: true });
  await once.tap();
  await monthly.tap();
  await expect(monthly).toHaveAttribute('aria-pressed', 'true');
  expect(await shadow(once)).toBe('none');
  expect(await shadow(monthly)).toBe('none');
  await page.getByRole('button', { name: 'More' }).tap();
  await page.getByRole('button', { name: 'More' }).tap();
  expect(await shadow(page.getByRole('button', { name: 'More' }))).toBe('none');
  await context.close();
});

test('a time range changes under the mouse, and the chosen one stays', async ({ tab: page, server }) => {
  await seed(server, sampleYear(year));
  await page.goto(server.url);
  const ranges = page.getByRole('group', { name: 'Range' }).getByRole('button');
  await expect(ranges.first()).toBeVisible({ timeout: 15_000 });
  const background = (what: Locator) => what.locator('> div').evaluate((node) => getComputedStyle(node).backgroundColor);
  const [on, off] = [ranges.and(page.locator('[aria-pressed=true]')), ranges.and(page.locator('[aria-pressed=false]')).first()];
  const [chosen, other] = [await background(on), await background(off)];
  await off.hover();
  expect(await background(off)).not.toBe(other);
  await on.hover();
  expect(await background(on)).toBe(chosen);
  expect(await background(off)).toBe(other);
});

test('Remove gets another color under the mouse, and is level with the other buttons', async ({ tab: page, server }) => {
  await seed(server, sampleYear(year));
  await page.goto(`${server.url}/income`);
  await expect(row(page, 'Base pay')).toBeVisible({ timeout: 15_000 });
  await row(page, 'Base pay').click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Base');
  const remove = page.getByRole('button', { name: 'Remove', exact: true });
  const middle = async (what: Locator) => {
    const box = (await what.boundingBox())!;
    return box.y + box.height / 2;
  };
  const level = await middle(page.getByRole('button', { name: 'Save', exact: true }));
  for (const what of [remove, page.getByText('Unsaved changes')]) expect(Math.abs((await middle(what)) - level)).toBeLessThan(0.6);

  const text = remove.getByText('Remove');
  const red = await color(text);
  await remove.hover();
  expect(await color(text)).not.toBe(red);
  expect(await text.evaluate((node) => getComputedStyle(node).textDecorationLine)).toBe('none');
});

test('a dropdown opens in the page, where the browser can do that', async ({ tab: page, server }) => {
  await seed(server, sampleYear(year));
  await page.goto(`${server.url}/income`);
  await expect(row(page, 'Base pay')).toBeVisible({ timeout: 15_000 });
  await row(page, 'Base pay').click();
  const from = page.getByLabel('From', { exact: true }).first();
  test.skip(!(await page.evaluate(() => CSS.supports('appearance', 'base-select'))), 'This browser has only its own list');
  const field = (await from.boundingBox())!;
  await from.click();
  const option = from.getByRole('option', { name: `March ${year}` });
  await expect(option).toBeVisible();
  expect(await from.boundingBox()).toEqual(field);
  await option.click();
  await expect(option).toBeHidden();
  await expect(from).toHaveValue(`${year}-03`);
  // With the keyboard too.
  await from.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(from).toHaveValue(`${year}-04`);
});

test('scroll bars have the colors of the theme, and take little room', async ({ tab: page, server, browserName }) => {
  await seed(server, sampleYear(year));
  await page.setViewportSize({ width: 1200, height: 500 });
  await page.goto(`${server.url}/income`);
  await expect(row(page, 'Base pay')).toBeVisible({ timeout: 15_000 });
  const bar = () =>
    row(page, 'Base pay').evaluate((node) => {
      let at: HTMLElement | null = node as HTMLElement;
      while (at && !(at.scrollHeight > at.clientHeight && /auto|scroll/.test(getComputedStyle(at).overflowY))) at = at.parentElement;
      if (!at) throw new Error('Nothing scrolls');
      return { width: at.offsetWidth - at.clientWidth, thumb: getComputedStyle(at, '::-webkit-scrollbar-thumb').backgroundColor, colors: getComputedStyle(at).scrollbarColor };
    });
  const light = await bar();
  expect(light.width).toBeLessThanOrEqual(12);
  await page.emulateMedia({ colorScheme: 'dark' });
  const part = browserName === 'firefox' ? 'colors' : 'thumb';
  await expect.poll(async () => (await bar())[part]).not.toBe(light[part]);
});
