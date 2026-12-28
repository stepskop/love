import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { formatMoney, parseMoney } from '@love/core';
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test';

import { TestServer } from '../server';

interface Fixtures {
  server: TestServer;
  /** Starts a separate browser with its own data, like another computer. */
  newBrowser: () => Promise<BrowserContext>;
  /** A tab in one such browser. */
  tab: Page;
}

export const test = base.extend<Fixtures>({
  server: async ({}, use) => {
    const server = await TestServer.start();
    await use(server);
    await server.remove();
  },

  // Playwright's usual page is like a private window. Browsers treat storage there differently, so
  // these tests use a normal profile in a folder.
  newBrowser: async ({ playwright, browserName }, use, info) => {
    const started: { context: BrowserContext; folder: string }[] = [];
    await use(async () => {
      const folder = mkdtempSync(join(tmpdir(), 'love-browser-'));
      const context = await playwright[browserName].launchPersistentContext(folder);
      started.push({ context, folder });
      return context;
    });
    for (const { context, folder } of started) {
      if (info.status !== info.expectedStatus) {
        for (const page of context.pages()) {
          const text = await page.locator('body').innerText({ timeout: 2_000 }).catch((error) => String(error));
          console.log(`${info.project.name}, "${info.title}", ${page.url()} shows:\n${text}\n`);
        }
      }
      await context.close();
      rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
    }
  },

  tab: async ({ newBrowser }, use) => use(await (await newBrowser()).newPage()),
});
export { expect };

/** Opens the app and waits until its files are kept for opening offline. */
export async function open(page: Page, server: TestServer) {
  await page.goto(server.url);
  await page.getByRole('heading', { name: 'Income' }).waitFor({ timeout: 15_000 });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
}

export const status = (page: Page) => page.getByTestId('status');
export const item = (page: Page) => page.getByTestId('item');
export const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

// The status and the items are shown together, so once the new value is on the page the status is current too.

export async function add(page: Page, name: string, amount: string) {
  await click(page, 'Add income');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Amount, Kč').fill(amount);
  await click(page, 'Save');
  await expect(item(page).filter({ hasText: name })).toBeVisible();
}

export async function edit(page: Page, label: 'Name' | 'Amount, Kč', value: string) {
  await click(page, 'Edit');
  await page.getByLabel(label).fill(value);
  await click(page, 'Save');
  const shown = label === 'Name' ? value : formatMoney(parseMoney(value, 'CZK')!);
  await expect(item(page).getByText(shown, { exact: true })).toBeVisible();
}
