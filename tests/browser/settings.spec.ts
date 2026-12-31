import type { Page } from '@playwright/test';

import { addStream, click, expect, row, sampleYear, seed, status, test } from './fixtures';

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

test('a see-through frame of a browser extension stays see-through in dark mode', async ({ tab: page, server }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(`${server.url}/settings`);
  await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => background(page)).toBe(DARK);
  // Bitwarden's pop-ups are made like this: "auto" for the one that saves a login, "normal" for the one at a field.
  await page.evaluate(async () => {
    for (const colorScheme of ['auto', 'normal']) {
      const frame = document.createElement('iframe');
      frame.srcdoc = '<!doctype html><title>Extension</title>';
      frame.style.cssText = `position:fixed;top:0;right:${colorScheme === 'auto' ? 0 : 300}px;width:300px;height:300px;border:0;color-scheme:${colorScheme}`;
      const loaded = new Promise((done) => frame.addEventListener('load', done));
      document.body.append(frame);
      await loaded;
    }
  });
  // With the frames and without them, until the page itself has stopped changing.
  await expect(async () => {
    const shown = await page.screenshot();
    const hidden = await page.screenshot({ style: 'iframe { visibility: hidden }' });
    expect(shown.equals(hidden)).toBe(true);
  }).toPass({ timeout: 10_000 });
});

test('a look from another version of the app is not a problem', async ({ tab: page, server }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => localStorage.setItem('appearance', '{"mode":"sepia"'));
  await page.goto(`${server.url}/settings`);
  await expect(button(page, 'System')).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 });
  await expect(button(page, 'Blue')).toHaveAttribute('aria-pressed', 'true');
});

test('a backup brings everything back', async ({ tab: page, server }) => {
  await seed(server, sampleYear(new Date().getFullYear() + 1));
  await page.goto(`${server.url}/settings`);
  const [download] = await Promise.all([page.waitForEvent('download'), click(page, 'Save a backup')]);
  expect(download.suggestedFilename()).toMatch(/^love-backup-\d{4}-\d\d-\d\d\.json$/);
  const file = await download.path();

  const pick = async (path: string | { name: string; mimeType: string; buffer: Buffer }) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click(page, 'Restore')]);
    await chooser.setFiles(path);
  };
  await pick({ name: 'photo.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.getByRole('alert')).toContainText('isn’t a backup of Love');

  await page.goto(`${server.url}/income`);
  await addStream(page, 'Added later');
  await page.goto(`${server.url}/settings`);
  await pick(file);
  const question = page.getByRole('dialog', { name: 'Replace everything with this backup?' });
  await expect(question).toContainText('It was saved today.');
  await question.getByRole('button', { name: 'Restore' }).click();
  await expect(question).toBeHidden();
  await expect(page.getByText('The backup is restored.')).toBeVisible();
  await page.getByRole('link', { name: 'Incomes' }).click();
  await expect(row(page, 'Base pay')).toBeVisible();
  await expect(page.getByText('Added later')).toHaveCount(0);
});
