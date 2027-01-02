import { randomBytes } from 'node:crypto';

import { SETTINGS_ID, uuidv7, type Edit, type Plan } from '@love/core';
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test';

import { sample } from '../../packages/core/src/sample';
import { TestServer } from '../server';

interface Fixtures {
  /** Off by default. These tests fill in and save a form before it has unfolded, which no person can, and then miss a button that moves. */
  motion: boolean;
  server: TestServer;
  /** Off for the tests about signing in. */
  signedIn: boolean;
  /** Starts a separate browser that is signed in, like another computer. */
  newBrowser: () => Promise<BrowserContext>;
  /** A tab in one such browser. */
  tab: Page;
}

export const test = base.extend<Fixtures>({
  motion: [false, { option: true }],

  signedIn: [true, { option: true }],

  server: async ({ signedIn }, use) => {
    const server = await TestServer.start({ account: signedIn });
    await use(server);
    await server.remove();
  },

  newBrowser: async ({ browser, motion, server, signedIn }, use, info) => {
    const started: BrowserContext[] = [];
    await use(async () => {
      const context = await browser.newContext({ reducedMotion: motion ? 'no-preference' : 'reduce' });
      started.push(context);
      if (signedIn) await signIn(context, server);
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

/** Signs a browser in without the form. */
export const signIn = (context: BrowserContext, server: TestServer) =>
  context.addCookies([{ name: 'love_session', value: server.token, url: server.url, httpOnly: true, sameSite: 'Strict' }]);

/** Opens the Income screen and waits until it shows the data. */
export async function open(page: Page, server: TestServer) {
  await page.goto(`${server.url}/income`);
  await page.getByRole('button', { name: 'New income' }).waitFor({ timeout: 15_000 });
}

export const status = (page: Page) => page.getByTestId('status');
export const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
/**
 * Scrolls a wide page up, until its navigation has its full size. Playwright scrolls there too before it presses a link
 * in it, and the navigation could then grow between the mouse going down and up, so that nothing is pressed.
 */
export async function scrollUp(page: Page) {
  await page.getByTestId('under-nav').filter({ visible: true }).evaluate((scrolled) => scrolled.scrollTo({ top: 0 }));
  await expect.poll(async () => (await page.getByTestId('top-nav').filter({ visible: true }).boundingBox())!.height).toBeGreaterThan(80);
}
/** A line in the list. It is one button that reads as "Base pay 95 000 Kč". */
export const row = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name} `) });

export async function fill(page: Page, fields: Record<string, string>) {
  for (const [label, value] of Object.entries(fields)) await page.getByLabel(label, { exact: true }).fill(value);
}

export async function addStream(page: Page, name: string) {
  await click(page, 'New income');
  await fill(page, { Name: name });
  await click(page, 'Save');
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

interface Item {
  name: string;
  amount: string;
  repeats?: 'Quarterly' | 'Once';
  month?: string;
  invoiceOnly?: boolean;
}

/** Fills in the form that is open for a new item, and saves it. */
export async function saveItem(page: Page, { name, amount, repeats, month, invoiceOnly }: Item) {
  await fill(page, { Name: name, 'Amount in Kč': amount });
  if (repeats) await click(page, repeats);
  if (month) await page.getByLabel('Month', { exact: true }).selectOption(month);
  if (invoiceOnly) await page.getByRole('checkbox', { name: /Reaches my bank/ }).click();
  await click(page, 'Save');
  await expect(row(page, name)).toBeVisible();
}

export async function addItem(page: Page, item: Item) {
  await page.getByRole('button', { name: 'Add pay or deduction' }).last().click(); // Of the newest stream.
  await saveItem(page, item);
}

/** Loads the page again as on a touch screen, where everything to tap stays big enough for a finger. */
export async function withFinger(page: Page) {
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query) => real(query === '(pointer: fine)' ? 'not all' : query);
  });
  await page.reload();
}

/** The window or the pull-up with the form. */
export const form = (page: Page, title: string) => page.getByRole('dialog', { name: title, exact: true });
/** Presses the page behind the form. */
export const pressOutside = (page: Page) => page.getByTestId('outside').click({ position: { x: 4, y: 4 } });

/** The question about unsaved changes. */
export const dialog = (page: Page) => page.getByRole('dialog', { name: 'Save your changes?' });
export const answer = async (page: Page, choice: 'Save' | 'Discard changes' | 'Keep editing') => {
  await dialog(page).getByRole('button', { name: choice }).click();
  await expect(dialog(page)).toBeHidden();
};

/** Saves straight to the server, for tests that need a lot of data and are about something else. */
export async function seed(server: TestServer, edits: Edit[]) {
  const response = await server.post('/edits', { editId: uuidv7(Date.now(), randomBytes(10)), edits }, server.signedIn);
  if (!response.ok) throw new Error(`Not saved: ${response.status} ${await response.text()}`);
}

/** The example year of the design, in `year`, without investing. */
export function sampleYear(year: number): Edit[] {
  const { streams, spending, taxes, postponements } = JSON.parse(JSON.stringify(sample()).replaceAll('2027-', `${year}-`).replaceAll('2028-', `${year + 1}-`)) as Plan;
  let made = 0;
  const id = () => uuidv7(Date.now() + made++, randomBytes(10));
  const items = new Map<string, string>();
  const edits: Edit[] = [];
  for (const { name, currency, paidAfter, items: inside } of streams) {
    const streamId = id();
    edits.push({ kind: 'income_stream', id: streamId, fields: { name, currency, paidAfter } });
    for (const { id: old, ...item } of inside) {
      items.set(old, id());
      edits.push({ kind: 'income_item', id: items.get(old)!, fields: { ...item, streamId } });
    }
  }
  for (const { id: _, ...item } of spending) edits.push({ kind: 'spending_item', id: id(), fields: item });
  for (const { itemId, ...move } of postponements) edits.push({ kind: 'postponement', id: id(), fields: { ...move, itemId: items.get(itemId)! } });
  const taxSetups = taxes.map(({ setup: { id: _, name, currency, ...rules }, from }) => {
    const setupId = id();
    edits.push({ kind: 'tax_setup', id: setupId, fields: { name, currency, taxes: rules } });
    return { from, setupId };
  });
  edits.push({ kind: 'settings', id: SETTINGS_ID, fields: { taxSetups, start: { month: `${year}-01`, minor: 0 } } });
  return edits;
}
