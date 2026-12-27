import { formatMoney, parseMoney } from '@love/core';
import { expect, test as base, type Page } from '@playwright/test';

import { TestServer } from '../server';

export const test = base.extend<{ server: TestServer }>({
  server: async ({}, use) => {
    const server = await TestServer.start();
    await use(server);
    await server.remove();
  },
});
export { expect };

/** Opens the app and waits until its files are kept for opening offline. */
export async function open(page: Page, server: TestServer) {
  await page.goto(server.url);
  await page.getByRole('heading', { name: 'Income' }).waitFor();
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
