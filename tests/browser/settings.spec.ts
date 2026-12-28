import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const LIGHT = 'rgb(244, 244, 245)';
const DARK = 'rgb(0, 0, 0)';

test('the theme and color change at once, and stay after opening the app again', async ({ tab: page, server }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(`${server.url}/settings`);
  await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible({ timeout: 15_000 });
  await expect(button(page, 'System')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => background(page)).toBe(LIGHT);

  await button(page, 'Dark').click();
  await button(page, 'Violet').click();
  await expect.poll(() => background(page)).toBe(DARK);

  await page.goto(`${server.url}/settings`);
  await expect(button(page, 'Dark')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'Violet')).toHaveAttribute('aria-pressed', 'true');
  expect(await background(page)).toBe(DARK);

  // "System" follows the computer again.
  await button(page, 'System').click();
  await expect.poll(() => background(page)).toBe(LIGHT);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => background(page)).toBe(DARK);
});

test('a look from another version of the app is not a problem', async ({ tab: page, server }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => localStorage.setItem('appearance', '{"mode":"sepia"'));
  await page.goto(`${server.url}/settings`);
  await expect(button(page, 'System')).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 });
  await expect(button(page, 'Blue')).toHaveAttribute('aria-pressed', 'true');
});
