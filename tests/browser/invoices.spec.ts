import { uuidv7, type Edit } from '@love/core';
import type { Page } from '@playwright/test';

import { FAKTUROID_KEYS, fakeInvoice } from '../fakturoid';
import type { TestServer } from '../server';
import { asDevice } from './desktop';
import { answer, click, expect, fill, form, seed, test } from './fixtures';

const kc = (text: string) => `${text.replaceAll(' ', '\u00a0')}\u00a0Kč`;
/** The same day as in the browser. */
const day = (from = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + from);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const typed = (date: string) => date.split('-').reverse().map(Number).join('.');

const connect = async (page: Page, secret = FAKTUROID_KEYS.secret) => {
  await fill(page, { 'Client ID': FAKTUROID_KEYS.id, 'Client Secret': secret, 'Contact email': FAKTUROID_KEYS.email });
  await click(page, 'Connect');
};
const row = (page: Page, name: RegExp) => page.getByRole('table', { name: 'Invoices' }).getByRole('row', { name });

/** Every month: 95 000 Kč, and 8 000 Kč that is only on the invoice. */
async function seedNorthwind(server: TestServer, name = 'Northwind s.r.o.') {
  const [streamId, pay, rental] = [1, 2, 3].map((n) => uuidv7(Date.now() - 1000 + n, new Uint8Array(10)));
  const schedule = { kind: 'repeat', every: 1, from: '2020-01' } as const;
  const edits: Edit[] = [
    { kind: 'income_stream', id: streamId!, fields: { name, currency: 'CZK', paidAfter: 0 } },
    { kind: 'income_item', id: pay!, fields: { streamId: streamId!, name: 'Base pay', amount: { minor: 95_000_00 }, schedule, reachesBank: true } },
    { kind: 'income_item', id: rental!, fields: { streamId: streamId!, name: 'Office rental', amount: { minor: 8_000_00 }, schedule, reachesBank: false } },
  ];
  await seed(server, edits);
}

async function openInvoices(page: Page, server: TestServer) {
  await page.goto(`${server.url}/invoices`);
  await click(page, 'Connect Fakturoid');
  await connect(page);
  await expect(form(page, 'Fakturoid')).toBeHidden();
}

test('connects Fakturoid, shows what waits and what is late, and refreshes', async ({ tab: page, server }) => {
  server.fakturoid.invoices = [
    fakeInvoice(1, { due_on: day(4), total: '15000.0' }),
    fakeInvoice(2, { due_on: day(-3), total: '6000.0', client_name: 'Lumen Studio', status: 'overdue' }),
    fakeInvoice(3, { due_on: day(-30), total: '22000.0', status: 'paid' }),
  ];
  await page.goto(`${server.url}/invoices`);
  await click(page, 'Connect Fakturoid');
  const window = form(page, 'Fakturoid');
  await click(page, 'Connect');
  await expect(window.getByText('Paste the Client ID from Fakturoid.')).toBeVisible();
  await expect(window.getByText('Enter an email, such as me@example.com')).toBeVisible();
  await connect(page, 'wrong');
  await expect(window.getByRole('alert')).toContainText('Fakturoid isn’t connected. Fakturoid doesn’t accept this Client ID');
  await connect(page);
  await expect(window).toBeHidden();

  await expect(page.getByText(kc('21 000'))).toBeVisible();
  await expect(page.getByText('2 invoices, overdue included')).toBeVisible();
  await expect(page.getByText('Lumen Studio, 3 days late')).toBeVisible();
  await expect(page.getByText(/^6 of 1\s500$/)).toBeVisible(); // The refused one counts too.
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /Invoices/ })).toContainText('1 overdue');
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(4);
  await expect(row(page, /2026-0002/)).toContainText('Overdue');
  await click(page, 'Paid');
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(2);
  await click(page, 'All');

  await server.query('UPDATE connections SET refreshed_at = refreshed_at - 60000');
  server.fakturoid.invoices[1]!.status = 'paid';
  await click(page, 'Refresh');
  await expect(page.getByText('Nothing is late')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).not.toContainText('overdue');
  await server.query('UPDATE connections SET refreshed_at = refreshed_at - 60000');
  server.fakturoid.instead = () => [503, {}];
  await click(page, 'Refresh');
  await expect(page.getByRole('alert')).toHaveText('Fakturoid doesn’t work now. Try again later.');
  await expect(row(page, /2026-0002/)).toContainText('Paid');
});

test('a new invoice is filled in from the income, and issued only after the question', async ({ tab: page, server }) => {
  await seedNorthwind(server);
  await openInvoices(page, server);
  await click(page, 'New invoice');
  const window = form(page, 'New invoice');
  await expect(page.getByLabel('Client', { exact: true }).locator('option:checked')).toHaveText('Northwind s.r.o.');
  await expect(page.getByLabel('Issue date')).toHaveValue(typed(day()));
  await expect(page.getByLabel('Due date')).toHaveValue(typed(day(30)));
  await expect(window.getByText(/^Items, filled in from your \w+ income$/)).toBeVisible();
  await expect(page.getByLabel('Fill in from')).toHaveCount(0);
  await expect(page.getByLabel('Item 2')).toHaveValue('Office rental');
  await expect(window.getByRole('group', { name: 'Office rental' }).getByRole('checkbox')).not.toBeChecked();
  await expect(window.getByText(kc('103 000'))).toBeVisible();
  await expect(window.getByText(kc('95 000'))).toBeVisible();

  await click(page, 'Add item');
  await click(page, 'Issue in Fakturoid');
  await expect(window.getByText('Enter a name')).toBeVisible();
  await fill(page, { 'Item 3': 'Bonus', 'Amount of Bonus, Kč': '1 500,50' });

  // Closing asks nothing, and keeps what was typed.
  await click(page, 'Close');
  await expect(window).toBeHidden();
  await click(page, 'New invoice');
  await expect(page.getByLabel('Item 3')).toHaveValue('Bonus');

  await click(page, 'Issue in Fakturoid');
  await expect(window.getByText(`Issue ${kc('104 500,50')} to Northwind s.r.o.? It gets a real invoice number and uses 2 requests.`)).toBeVisible();
  // A change needs a new question, and so does Escape.
  await click(page, 'Keep editing');
  await click(page, 'Issue in Fakturoid');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Issue invoice' })).toHaveCount(0);
  await click(page, 'Issue in Fakturoid');
  expect(server.fakturoid.created).toEqual([]);
  await click(page, 'Issue invoice');
  await expect(window).toBeHidden();

  const year = day().slice(0, 4);
  await expect(page.getByText(`Invoice ${year}-0001 is issued. Love doesn’t send it to Northwind s.r.o.`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open in Fakturoid' })).toBeVisible();
  const made = row(page, new RegExp(`${year}-0001`));
  await expect(made).toContainText(`${kc('104 500,50')}`);
  await expect(made).toContainText(kc('96 500,50'));
  await expect(made).toContainText('Issued');
  expect(server.fakturoid.created).toHaveLength(1);
  expect(server.fakturoid.created[0]!.lines).toEqual([
    { name: 'Base pay', quantity: '1', unit_price: '95000.00', vat_rate: 0 },
    { name: 'Office rental', quantity: '1', unit_price: '8000.00', vat_rate: 0 },
    { name: 'Bonus', quantity: '1', unit_price: '1500.50', vat_rate: 0 },
  ]);

  // The next one starts again, and says that there is one already.
  await click(page, 'New invoice');
  await expect(page.getByLabel('Item 3')).toHaveCount(0);
  await expect(window.getByText(`Northwind s.r.o. already has the invoice ${year}-0001`)).toBeVisible();
  await click(page, 'Close');

  // The Overview says when it is due, instead of what was planned for this month.
  await page.getByRole('link', { name: /Overview/ }).click();
  await expect(page.getByText('Northwind s.r.o. invoice').locator('../..')).toContainText(`+${kc('96 500,50')}`);
});

test('when the answer is lost, trying again doesn’t issue a second invoice', async ({ tab: page, server }) => {
  await seedNorthwind(server);
  await openInvoices(page, server);
  server.fakturoid.loses = (asked) => (asked.includes('oauth') ? undefined : 0);
  await click(page, 'New invoice');
  await click(page, 'Issue in Fakturoid');
  await click(page, 'Issue invoice');
  const window = form(page, 'New invoice');
  await expect(window.getByRole('alert')).toContainText(/^Fakturoid didn’t answer, so it isn’t known whether the invoice was issued/);
  server.fakturoid.loses = undefined;
  await click(page, 'Issue invoice');
  await expect(window).toBeHidden();
  expect(server.fakturoid.created).toHaveLength(1);
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(2);
});

test('remembers which income a client with another name pays', async ({ tab: page, server }) => {
  await seedNorthwind(server, 'My big client');
  await openInvoices(page, server);
  await page.goto(`${server.url}/invoices/new`); // Its address works too.
  await page.getByLabel('Client', { exact: true }).selectOption('Northwind s.r.o.');
  await page.getByLabel('Fill in from').selectOption('My big client');
  await expect(page.getByLabel('Item 1')).toHaveValue('Base pay');
  await click(page, 'Issue in Fakturoid');
  await click(page, 'Issue invoice');
  await expect(form(page, 'New invoice')).toBeHidden();
  await click(page, 'New invoice');
  await expect(page.getByLabel('Client', { exact: true }).locator('option:checked')).toHaveText('Northwind s.r.o.');
  await expect(page.getByLabel('Fill in from').locator('option:checked')).toHaveText('My big client');
  await expect(page.getByLabel('Item 1')).toHaveValue('Base pay');
});

test('an account with VAT only shows its invoices', async ({ tab: page, server }) => {
  server.fakturoid.account.vat_mode = 'vat_payer';
  await openInvoices(page, server);
  await expect(page.getByText(/^Love can’t issue invoices with VAT yet/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'New invoice' })).toHaveCount(0);
});

test('Settings has Fakturoid too, with how many requests the plan allows', async ({ tab: page, server }) => {
  await page.goto(`${server.url}/settings`);
  await click(page, 'Connect Fakturoid');
  await fill(page, { 'Client ID': FAKTUROID_KEYS.id });
  await click(page, 'Close');
  await answer(page, 'Keep editing');
  await connect(page);
  await expect(page.getByText('Made Up')).toBeVisible();
  await page.getByRole('button', { name: /^Fakturoid requests a month/ }).click();
  await fill(page, { 'Requests a month': '0' });
  await click(page, 'Save');
  await expect(page.getByText('Enter a number, such as 1 500')).toBeVisible();
  await fill(page, { 'Requests a month': '500' });
  await click(page, 'Save');
  await page.getByRole('link', { name: /Invoices/ }).click();
  await expect(page.getByText('5 of 500')).toBeVisible();
  await page.getByRole('link', { name: 'Settings' }).click();
  await click(page, 'Disconnect Fakturoid');
  await page.getByRole('dialog', { name: 'Disconnect Fakturoid?' }).getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.getByLabel('Connect Fakturoid', { exact: true })).toBeVisible();
});

test('on the phone, with the sums in one card and in the menu', async ({ tab: page, server }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedNorthwind(server);
  server.fakturoid.invoices = [fakeInvoice(2, { due_on: day(-1), total: '6000.0', client_name: 'Lumen Studio' })];
  await openInvoices(page, server);
  await expect(page.getByText('Lumen Studio, 1 day late')).toBeVisible();
  await click(page, 'New invoice');
  await click(page, 'Issue in Fakturoid');
  await click(page, 'Issue invoice');
  await expect(form(page, 'New invoice')).toBeHidden();
  await expect(page.getByText(`${kc('95 000')} to bank`)).toBeVisible();
  await page.getByRole('button', { name: /^Invoices|^More/ }).last().click();
  await expect(page.getByText(`${kc('109 000')} waiting, ${kc('6 000')} overdue`)).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('a computer without a server says that it needs one', async ({ tab: page, server }) => {
  await asDevice(page);
  await page.goto(server.url);
  await page.getByRole('button', { name: /^Only on this device/ }).click();
  await page.getByRole('link', { name: /Invoices/ }).click();
  await expect(page.getByText('Connect Love to your server first.')).toBeVisible();
});
