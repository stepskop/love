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

/** Opens the Income screen and waits until it shows the data. */
export async function open(page: Page, server: TestServer) {
  await page.goto(`${server.url}/income`);
  await page.getByRole('button', { name: 'New stream' }).waitFor({ timeout: 15_000 });
}

export const status = (page: Page) => page.getByTestId('status');
export const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
/** A line in the list. It is one button that reads as "Base pay Every month 95 000 Kč". */
export const row = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name} `) });

export async function fill(page: Page, fields: Record<string, string>) {
  for (const [label, value] of Object.entries(fields)) await page.getByLabel(label, { exact: true }).fill(value);
}

export async function addStream(page: Page, name: string) {
  await click(page, 'New stream');
  await fill(page, { Name: name });
  await click(page, 'Save');
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

interface Item {
  name: string;
  amount?: string;
  formula?: string;
  percents?: Record<string, string>;
  repeats?: 'Quarterly' | 'Once';
  month?: string;
  invoiceOnly?: boolean;
}

/** Fills in the form that is open for a new item, and saves it. */
export async function saveItem(page: Page, { name, amount, formula, percents = {}, repeats, month, invoiceOnly }: Item) {
  await fill(page, { Name: name });
  if (amount !== undefined) await fill(page, { 'Amount in Kč': amount });
  if (formula !== undefined) {
    await click(page, 'Formula');
    await page.getByRole('textbox', { name: 'Formula' }).fill(formula);
    await fill(page, Object.fromEntries(Object.entries(percents).map(([key, value]) => [`${key} %`, value])));
  }
  if (repeats) await click(page, repeats);
  if (month) await page.getByLabel('Paid in').selectOption(month);
  if (invoiceOnly) await page.getByRole('checkbox', { name: /Reaches my bank/ }).click();
  await click(page, 'Save');
  await expect(row(page, name)).toBeVisible();
}

export async function addItem(page: Page, item: Item) {
  await click(page, 'Add income or deduction');
  await saveItem(page, item);
}
