import type { Page } from '@playwright/test';

import type { TestServer } from '../server';
import { expect, row, sampleYear, seed, test } from './fixtures';

const now = new Date();
const year = now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
const FULL = 128;
const SLIM = 48;

async function open(page: Page, server: TestServer, height = 500) {
  await page.setViewportSize({ width: 1280, height });
  await seed(server, sampleYear(year));
  await page.goto(`${server.url}/income`);
  await expect(row(page, 'Base pay')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('opening')).toHaveCount(0); // The mouse would scroll nothing under it.
}

const bar = (page: Page) => page.getByTestId('top-nav').filter({ visible: true });
/** None while one page takes over from another. */
const height = async (page: Page) => {
  const all = await bar(page).evaluateAll((bars) => bars.map((one) => Math.round(one.getBoundingClientRect().height)));
  return all.length === 1 ? all[0] : undefined;
};
const link = (page: Page, name: string) => bar(page).getByRole('link', { name: new RegExp(`^${name}`) });
/** Clicks as a person does. `click()` scrolls the page nearly to its top first, because of the space that the page keeps for the navigation. */
async function press(page: Page, name: string) {
  const box = (await link(page, name).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}
/** How far the page that is open is scrolled. */
const scrolled = (page: Page) =>
  bar(page).evaluate((node) => {
    let parent = node.parentElement!;
    while (getComputedStyle(parent).overflowY !== 'scroll' && getComputedStyle(parent).overflowY !== 'auto') parent = parent.parentElement!;
    return Math.round(parent.scrollTop);
  });
/** Scrolls with the mouse over the page, as a person does. */
async function scroll(page: Page, by: number) {
  await page.mouse.move(640, 400);
  await page.mouse.wheel(0, by);
}

test('the navigation stays at the top, and is slim while the page is scrolled', async ({ tab: page, server }) => {
  await open(page, server);
  expect(await height(page)).toBe(FULL);
  await expect(bar(page).getByText('Love')).toHaveCSS('opacity', '1');

  const whole = { first: (await link(page, 'Overview').boundingBox())!, last: (await link(page, 'Investments').boundingBox())! };

  // A little is not enough.
  await scroll(page, 40);
  await page.waitForTimeout(200);
  expect(await height(page)).toBe(FULL);
  await scroll(page, 60);
  await expect.poll(() => height(page)).toBe(SLIM);
  expect((await bar(page).boundingBox())!.y).toBe(0);

  // Its line goes on over the scroll bar, up to the edge of the window.
  const line = page.getByTestId('line-over-scroll-bar').filter({ visible: true });
  if (await line.count()) {
    await expect(line).toHaveCSS('opacity', '1');
    await expect.poll(async () => Math.round((await line.boundingBox())!.y)).toBe(SLIM - 1);
    const [box, beside] = [(await line.boundingBox())!, (await bar(page).boundingBox())!];
    expect([box.x, box.x + box.width]).toEqual([beside.x + beside.width, 1280]);
  }

  // Every place is still there, in one line, and nothing covers another one.
  const boxes = [];
  for (const name of ['Overview', 'Incomes', 'Taxes', 'Expenses', 'Investments', 'Settings']) boxes.push((await link(page, name).boundingBox())!);
  for (const [i, box] of boxes.entries()) {
    expect(box.y).toBeCloseTo(boxes[0]!.y, 0);
    expect(box.height).toBeGreaterThanOrEqual(35);
    if (i > 0) expect(box.x).toBeGreaterThan(boxes[i - 1]!.x + boxes[i - 1]!.width);
  }
  // No name is cut off.
  for (const name of ['Overview', 'Incomes', 'Taxes', 'Expenses', 'Investments']) {
    expect(await link(page, name).getByText(name, { exact: true }).evaluate((node) => node.scrollWidth <= node.parentElement!.clientWidth)).toBe(true);
  }

  // The tiles go straight up, and the logo and Settings are beside them.
  expect(boxes[0]!.x).toBeCloseTo(whole.first.x, 0);
  expect(boxes[4]!.width).toBeCloseTo(whole.last.width, 0);
  const logo = (await bar(page).locator('svg').first().boundingBox())!;
  expect(logo.x + logo.width).toBeLessThan(boxes[0]!.x);

  // It scrolls with the mouse over it too, and is whole again only at the top.
  await page.mouse.move(640, 20);
  await page.mouse.wheel(0, -60);
  await page.waitForTimeout(200);
  expect(await height(page)).toBe(SLIM);
  await page.mouse.wheel(0, -400);
  await expect.poll(() => height(page)).toBe(FULL);
});

test('the slim navigation has the numbers beside the names, but only when all of them fit', async ({ tab: page, server }) => {
  await open(page, server);
  await scroll(page, 300);
  await expect.poll(() => height(page)).toBe(SLIM);
  const look = (name: string) =>
    link(page, name).evaluate((tile, name) => {
      const text = (wanted: (one: string) => boolean) => [...tile.querySelectorAll('div, span')].find((one) => one.children.length === 0 && wanted(one.textContent!))!;
      const [title, number] = [text((one) => one === name), text((one) => /Kč$/.test(one))];
      const [a, b, all] = [title, number, tile].map((one) => one.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect];
      return { seen: getComputedStyle(number.parentElement!).opacity === '1', beside: b.x > a.right && Math.abs(a.y + a.height / 2 - b.y - b.height / 2) < 1.5, inside: b.right < all.right };
    }, name);
  for (const name of ['Overview', 'Expenses']) await expect.poll(() => look(name)).toEqual({ seen: true, beside: true, inside: true });
  await page.setViewportSize({ width: 920, height: 500 });
  for (const name of ['Overview', 'Expenses']) await expect.poll(async () => (await look(name)).seen).toBe(false);
  await page.setViewportSize({ width: 1280, height: 500 });
  await expect.poll(async () => (await look('Overview')).seen).toBe(true);
});

test('a place opens from the slim navigation, and the next page starts at its top', async ({ tab: page, server }) => {
  await open(page, server);
  await scroll(page, 300);
  await expect.poll(() => height(page)).toBe(SLIM);
  await press(page, 'Expenses');
  await expect(row(page, 'Rent')).toBeVisible();
  await expect.poll(() => height(page)).toBe(FULL);
  // Also a page that was scrolled when it was left.
  await press(page, 'Incomes');
  await expect(row(page, 'Base pay')).toBeVisible();
  await page.waitForTimeout(200);
  expect(await height(page)).toBe(FULL);
  await expect(page.getByRole('heading', { name: 'Incomes' })).toBeInViewport();

  // And the page that is open.
  await scroll(page, 300);
  await expect.poll(() => height(page)).toBe(SLIM);
  await press(page, 'Incomes');
  await expect.poll(() => height(page)).toBe(FULL);

  // With the back button a page is as it was left. From every place it leads to the Overview.
  await press(page, 'Overview');
  await expect(page.getByRole('heading', { name: 'Where it goes' })).toBeVisible();
  await scroll(page, 300);
  await expect.poll(() => scrolled(page)).toBe(300);
  await press(page, 'Expenses');
  await expect.poll(() => height(page)).toBe(FULL);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Where it goes' })).toBeVisible();
  await expect.poll(() => height(page)).toBe(SLIM);
  expect(await scrolled(page)).toBe(300);
});

test('the keyboard never ends up under the navigation', async ({ tab: page, server }) => {
  await open(page, server);
  await scroll(page, 3_000);
  await expect.poll(() => height(page)).toBe(SLIM);
  await page.getByRole('button', { name: /./ }).last().focus();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Shift+Tab');
    // Safari scrolls a moment after the focus.
    await expect(async () => {
      const at = await page.evaluate(() => {
        const it = document.activeElement!;
        return { inNav: !!it.closest('[data-testid=top-nav]'), y: it.getBoundingClientRect().y };
      });
      if (!at.inNav) expect(at.y).toBeGreaterThanOrEqual((await height(page))!);
    }).toPass({ timeout: 5_000 });
  }
});

test.describe('with motion', () => {
  test.use({ motion: true });

  /** How the navigation that is shown looks in each frame. */
  async function watch(page: Page, act: () => Promise<void>) {
    await page.evaluate(() => {
      const seen: { height: number; taxes: number; logo: number; first: number; firstY: number }[] = [];
      Object.assign(window, { bars: seen });
      const look = () => {
        const nav = [...document.querySelectorAll('[data-testid=top-nav]')].find((one) => one.getBoundingClientRect().width > 0);
        if (nav) {
          const [first, , taxes] = [...nav.querySelectorAll('[role=navigation] a, nav a')].map((one) => one.getBoundingClientRect());
          const logo = nav.querySelector('svg')!.getBoundingClientRect();
          seen.push({ height: nav.getBoundingClientRect().height, taxes: taxes!.width, logo: logo.right, first: first!.x, firstY: first!.y - logo.bottom });
        }
        if ((window as unknown as { bars: unknown }).bars === seen) requestAnimationFrame(look);
      };
      look();
    });
    await act();
    await page.waitForTimeout(700);
    return page.evaluate(() => (window as unknown as { bars: { height: number; taxes: number; logo: number; first: number; firstY: number }[] }).bars);
  }
  const oneWay = (all: number[], way: 1 | -1) => all.forEach((one, i) => i > 0 && expect((one - all[i - 1]!) * way).toBeGreaterThanOrEqual(-0.5));

  test('it shrinks and grows smoothly, also into another page', async ({ tab: page, server }) => {
    await open(page, server);
    const apart = (all: Awaited<ReturnType<typeof watch>>) => {
      // Its round corner may come this close to the corner of the logo, which is empty.
      for (const { logo, first, firstY } of all) expect(Math.min(logo - first, -firstY)).toBeLessThan(7);
    };
    const between = (all: number[]) => all.filter((one) => one > SLIM + 1 && one < FULL - 1).length;

    const smaller = await watch(page, () => scroll(page, 300));
    expect([smaller[0]!.height, smaller.at(-1)!.height].map(Math.round)).toEqual([FULL, SLIM]);
    oneWay(smaller.map((one) => one.height), -1);
    for (const { taxes, first } of smaller) {
      expect(taxes).toBeCloseTo(smaller[0]!.taxes, 0);
      expect(first).toBeCloseTo(smaller[0]!.first, 0);
    }
    expect(between(smaller.map((one) => one.height))).toBeGreaterThan(0);
    apart(smaller);

    // A new page takes over a slim bar, and it grows there.
    const bigger = await watch(page, () => link(page, 'Expenses').click());
    expect([bigger[0]!.height, bigger.at(-1)!.height].map(Math.round)).toEqual([SLIM, FULL]);
    oneWay(bigger.map((one) => one.height), 1);
    expect(between(bigger.map((one) => one.height))).toBeGreaterThan(0);
    apart(bigger);
  });
});
