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

  newBrowser: async ({ browser }, use, info) => {
    const started: BrowserContext[] = [];
    await use(async () => {
      const context = await browser.newContext();
      started.push(context);
      return context;
    });
    for (const context of started) {
      if (info.status !== info.expectedStatus) {
        for (const page of context.pages()) {
          const text = await page.locator('body').innerText({ timeout: 2_000 }).catch((error) => String(error));
          console.log(`${info.project.name}, "${info.title}", ${page.url()} shows:\n${text}\n`);
        }
      }
      await context.close();
    }
  },

  tab: async ({ newBrowser }, use) => use(await (await newBrowser()).newPage()),
});
export { expect };

/** Opens the app and waits until it shows the data. */
export async function open(page: Page, server: TestServer) {
  await page.goto(server.url);
  await page.getByRole('heading', { name: 'Income' }).waitFor({ timeout: 15_000 });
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
