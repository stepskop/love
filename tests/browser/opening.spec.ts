import { SETTINGS_ID } from '@love/core';
import type { Page } from '@playwright/test';

import { ACCOUNT } from '../server';
import { asDevice } from './desktop';
import { click, expect, fill, sampleYear, seed, test } from './fixtures';

const year = new Date().getFullYear();
/** `OPENING_MS` in the app. */
const AT_LEAST = 600;

/** Notes when the logo over the app comes and goes, and every place it is drawn at. Call it before the page opens. */
const watch = () => {
  const seen = { from: 0, to: 0, places: [] as { x: number; y: number; width: number }[], twice: false };
  Object.assign(window, { seen });
  const look = () => {
    const cover = document.querySelector('[data-testid=opening]');
    const inNav = document.querySelector('[data-testid=top-nav] svg');
    if (cover) {
      seen.from ||= performance.now();
      const { x, y, width } = cover.querySelector('svg')!.getBoundingClientRect();
      seen.places.push({ x, y, width });
      if (inNav && getComputedStyle(inNav.parentElement!).opacity !== '0') seen.twice = true;
    } else if (seen.from) {
      seen.to ||= performance.now();
      if (inNav) {
        const { x, y, width } = inNav.getBoundingClientRect();
        seen.places.push({ x, y, width });
        return;
      }
    }
    requestAnimationFrame(look);
  };
  look();
};
type Seen = { from: number; to: number; places: { x: number; y: number; width: number }[]; twice: boolean };
/** Opens the app and waits until the logo has come and gone. */
async function seenOn(page: Page, url: string): Promise<Seen> {
  await page.addInitScript(watch);
  await page.goto(url);
  const seen = () => page.evaluate(() => (window as unknown as { seen: Seen }).seen);
  await expect.poll(async () => (await seen()).to, { timeout: 15_000 }).toBeGreaterThan(0);
  return seen();
}

test('the logo is there for a fixed time, also when the data is there sooner', async ({ tab: page, server }) => {
  const { from, to } = await seenOn(page, server.url);
  expect(to - from).toBeGreaterThan(AT_LEAST - 50);
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  // Only at the start, and not when a page opens.
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(page.getByTestId('opening')).toHaveCount(0);
});

test('words come only when it takes long, and the page is there at once after them', async ({ tab: page, server }) => {
  await seed(server, sampleYear(year));
  let letThrough = () => {};
  const held = new Promise<void>((resolve) => (letThrough = resolve));
  await page.route('**/api/v1/objects/**', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(server.url);
  const opening = page.getByTestId('opening');
  await expect(opening).toBeVisible();
  await expect(opening).toHaveText('');
  await expect(opening).toHaveText('Still opening your data…');
  letThrough();
  await expect(opening).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add one-time expense' })).toBeVisible();
});

test('an error is under the logo, and can be tried again', async ({ tab: page, server }) => {
  let broken = true;
  await page.route('**/api/v1/**', (route) => (broken ? route.abort() : route.continue()));
  await page.goto(server.url);
  await expect(page.getByTestId('opening').getByRole('alert')).toBeVisible({ timeout: 15_000 });
  broken = false;
  await click(page, 'Try again');
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  await expect(page.getByTestId('opening')).toHaveCount(0);
});

test('a new device gets the questions after the logo', async ({ tab: page, server }) => {
  await asDevice(page);
  await page.goto(server.url);
  await expect(page.getByTestId('opening')).toBeVisible();
  await expect(page.getByTestId('opening')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('a device starts with the last answer of its server, and doesn’t wait for a new one', async ({ tab: page, server }) => {
  const plan = { currency: 'EUR', monthly: 200_00, day: 5, goal: 100_000_00, until: `${year + 20}-04-08`, split: [{ name: 'World shares', share: 100, yearlyReturn: 0.08 }] } as const;
  await seed(server, [...sampleYear(year), { kind: 'settings', id: SETTINGS_ID, fields: { autoInvest: { ...plan, split: [...plan.split] } } }]);
  await asDevice(page);
  await page.goto(server.url);
  await page.getByRole('button', { name: /^On this device and a server/ }).click();
  await fill(page, { 'Server address': server.url, Email: ACCOUNT.email, Password: ACCOUNT.password });
  await page.getByText('Works at home only.').waitFor();
  const answered = page.waitForResponse('**/api/v1/connections');
  await page.getByLabel('Password').press('Enter');
  await (await answered).finished();
  const free = page.getByRole('button', { name: 'Add one-time expense' });
  await expect(free).toBeVisible();

  // The server never answers again.
  await page.route('**/api/v1/**', () => {});
  await page.reload();
  await expect(free).toBeVisible();
  await expect(page.getByTestId('opening')).toHaveCount(0);
});

test('on Windows the window can be closed while the app opens', async ({ tab: page, server }) => {
  const device = await asDevice(page, { windows: true });
  await page.route('**/*.ttf*', () => {}); // The fonts never come, so the logo stays.
  await page.goto(server.url);
  await expect(page.getByTestId('opening')).toBeVisible();
  await click(page, 'Close window');
  await expect.poll(() => device.pressed).toEqual(['close']);
  await expect(page.getByTestId('opening')).toBeVisible();
});

test.describe('with motion', () => {
  test.use({ motion: true });

  test('the logo moves from the middle to its place in the navigation', async ({ tab: page, server }) => {
    const { places, twice } = await seenOn(page, server.url);
    const { width, height } = page.viewportSize()!;
    const [first, last, inNav] = [places[0]!, places.at(-2)!, places.at(-1)!];
    expect(first.x + first.width / 2).toBeCloseTo(width / 2, 0);
    expect(first.y + first.width / 2).toBeCloseTo(height / 2, 0);
    // No jump when the one in the navigation takes over.
    for (const side of ['x', 'y', 'width'] as const) expect(Math.abs(last[side] - inNav[side])).toBeLessThan(1.5);
    expect(twice).toBe(false);
  });

  test('the logo also gets to its place when a busy browser starts the move late', async ({ tab: page, server }) => {
    await page.addInitScript(() => {
      const late = document.createElement('style');
      late.textContent = '[data-testid=opening] > :has(> svg) { transition-delay: 90ms !important }';
      addEventListener('DOMContentLoaded', () => document.head.append(late));
    });
    const { places } = await seenOn(page, server.url);
    const [last, inNav] = [places.at(-2)!, places.at(-1)!];
    for (const side of ['x', 'y', 'width'] as const) expect(Math.abs(last[side] - inNav[side])).toBeLessThan(1.5);
  });

  test('on a phone it fades out where it is, and doesn’t stand in the way', async ({ tab: page, server }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { places } = await seenOn(page, server.url);
    expect(new Set(places.map(({ x, y, width }) => `${x} ${y} ${width}`)).size).toBe(1);
    await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
  });
});
