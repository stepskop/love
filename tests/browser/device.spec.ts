// The screens for phones and the desktop app: where the data is, connecting to a server, and backups.
import type { Page } from '@playwright/test';

import type {} from '../../apps/app/src/data/desktop';
import { ACCOUNT } from '../server';
import { asDevice } from './desktop';
import { addStream, click, expect, fill, sampleYear, seed, status, test } from './fixtures';

const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const go = (page: Page, name: string) => page.getByRole('link', { name }).click();
const start = async (page: Page, choice: RegExp) => page.getByRole('button', { name: choice }).click();
const year = new Date().getFullYear() + 1;

test('starts without a server, connects later and combines both', async ({ tab: page, server, newBrowser }) => {
  await seed(server, sampleYear(year));
  await asDevice(page);
  await page.goto(server.url);
  await expect(title(page, 'Where should your data live?')).toBeVisible();
  await start(page, /^Only on this device/);
  await go(page, 'Incomes');
  await addStream(page, 'From the phone');
  await go(page, 'Settings');
  await expect(status(page)).toHaveText('Only on this device');

  await click(page, 'Connect to a server');
  const address = page.getByLabel('Server address');
  await expect(address).toBeFocused();
  await address.fill('http://love.example.com');
  await expect(page.getByRole('alert')).toContainText('Start with https://');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeDisabled();
  await address.fill(server.url);
  await expect(page.getByText('Works at home only.')).toBeVisible();
  await fill(page, { Email: ACCOUNT.email, Password: 'wrong' });
  await click(page, 'Sign in');
  await expect(page.getByRole('alert')).toHaveText('The email or the password is wrong.');
  await fill(page, { Password: ACCOUNT.password });
  await click(page, 'Sign in');

  await expect(title(page, 'Both places already have data')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Combine both' })).toBeChecked();
  await expect(page.getByText('This device was last changed today.')).toBeVisible();
  await click(page, 'Continue');
  await expect(status(page)).toHaveText('Synced');
  await expect(page.getByText(ACCOUNT.email)).toBeVisible();
  await expect(page.getByText('From before you connected today')).toBeVisible();
  await go(page, 'Incomes');
  await expect(page.getByRole('heading', { name: 'From the phone' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Northwind' })).toBeVisible();

  const other = await (await newBrowser()).newPage();
  await other.goto(`${server.url}/income`);
  await expect(other.getByRole('heading', { name: 'From the phone' })).toBeVisible();

  // The backup from before is only what the phone had.
  await go(page, 'Settings');
  await click(page, 'Restore the backup from before you connected');
  const question = page.getByRole('dialog', { name: 'Replace everything with this backup?' });
  await expect(question).toContainText('on the server and your other devices too');
  await question.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByText('The backup is restored.')).toBeVisible();
  await go(page, 'Incomes');
  await expect(page.getByRole('heading', { name: 'From the phone' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Northwind' })).toHaveCount(0);
});

test('starts with a server, keeps working when it is signed out, and disconnects', async ({ tab: page, server }) => {
  await seed(server, sampleYear(year));
  await asDevice(page);
  await page.goto(`${server.url}/settings`);
  await start(page, /^On this device and a server/);
  await page.getByRole('button', { name: 'Back' }).click();
  await start(page, /^On this device and a server/);
  await fill(page, { 'Server address': server.url, Email: ACCOUNT.email, Password: ACCOUNT.password });
  await page.getByText('Works at home only.').waitFor();
  await page.getByLabel('Password').press('Enter');
  await expect(status(page)).toHaveText('Synced');

  await server.query('DELETE FROM sessions');
  await click(page, 'Sync now');
  await expect(status(page)).toContainText('Sign in again to sync it.');
  await go(page, 'Incomes');
  await addStream(page, 'While signed out');
  await go(page, 'Settings');
  await click(page, 'Sign in again');
  await expect(page.getByLabel('Server address')).toHaveValue(server.url);
  await fill(page, { Password: ACCOUNT.password });
  await click(page, 'Sign in');
  await expect(status(page)).toHaveText('Synced');

  await click(page, 'Disconnect');
  const question = page.getByRole('dialog', { name: 'Stop syncing on this device?' });
  await question.getByRole('button', { name: 'Stop syncing' }).click();
  await expect(status(page)).toHaveText('Only on this device');
  await page.reload();
  await expect(status(page)).toHaveText('Only on this device');
  await go(page, 'Incomes');
  await expect(page.getByRole('heading', { name: 'While signed out' })).toBeVisible();
});

test('a device saves its backup as a file and restores it', async ({ tab: page, server }) => {
  const device = await asDevice(page);
  await page.goto(server.url);
  await start(page, /^Only on this device/);
  await go(page, 'Incomes');
  await addStream(page, 'Kept');
  await go(page, 'Settings');
  await click(page, 'Save a backup');
  await expect.poll(() => device.saved.length).toBe(1);
  await go(page, 'Incomes');
  await addStream(page, 'Added later');
  device.pick(device.saved[0]!.text);
  await go(page, 'Settings');
  await click(page, 'Restore');
  await page.getByRole('dialog').getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByText('The backup is restored.')).toBeVisible();
  await go(page, 'Incomes');
  await expect(page.getByRole('heading', { name: 'Kept' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Added later' })).toHaveCount(0);
});

test('deletes everything on the device, after a backup, and starts again', async ({ tab: page, server }) => {
  const device = await asDevice(page);
  await page.goto(server.url);
  await start(page, /^Only on this device/);
  await go(page, 'Incomes');
  await addStream(page, 'Deleted');
  await go(page, 'Settings');
  await click(page, 'Delete data');
  const question = page.getByRole('dialog', { name: 'Delete everything on this device?' });
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(question).toHaveCount(0);
  await click(page, 'Delete data');
  // A second click must not delete anything.
  await question.getByRole('button', { name: 'Save a backup first' }).dblclick();
  await expect(question.getByRole('status')).toHaveText('Check that the backup file is where you saved it.');
  await expect(question.getByRole('button', { name: 'Save it again' })).toBeEnabled();
  expect(device.saved.length).toBeGreaterThan(0);
  await question.getByRole('button', { name: 'Delete everything' }).click();

  await expect(title(page, 'Where should your data live?')).toBeVisible();
  await expect(page.getByText('Everything on this device is deleted.')).toBeVisible();
  await page.reload();
  await start(page, /^Only on this device/);
  await expect(page).toHaveURL(`${server.url}/`);
  await go(page, 'Incomes');
  await expect(page.getByRole('heading', { level: 1, name: 'Incomes' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Deleted' })).toHaveCount(0);
});

test('deletes only the copy of a device that syncs, and warns about what wasn’t sent', async ({ tab: page, server }) => {
  await seed(server, sampleYear(year));
  await asDevice(page);
  await page.goto(server.url);
  await start(page, /^On this device and a server/);
  await fill(page, { 'Server address': server.url, Email: ACCOUNT.email, Password: ACCOUNT.password });
  await page.getByText('Works at home only.').waitFor();
  await page.getByLabel('Password').press('Enter');
  await go(page, 'Incomes');
  await page.route('**/api/v1/changes*', (route) => route.abort());
  await addStream(page, 'Not sent yet');
  await go(page, 'Settings');
  await click(page, 'Delete data');
  await expect(page.getByRole('radio', { name: 'Only from this device' })).toBeChecked();
  // A second click must not delete anything.
  await page.getByRole('button', { name: 'Continue' }).dblclick();
  const question = page.getByRole('dialog', { name: 'Delete your data from this device?' });
  await expect(question.getByRole('status')).toContainText('sent to the server yet');
  await expect(question.getByRole('button', { name: 'Delete anyway' })).toBeVisible();
  await question.getByRole('button', { name: 'Sync now' }).click();
  await expect(question.getByRole('alert')).toContainText('There is no connection to the server.');
  await page.unroute('**/api/v1/changes*');
  await question.getByRole('button', { name: 'Sync now' }).click();
  await expect(question.getByRole('status')).toHaveCount(0);
  await page.waitForTimeout(1_000); // Until it no longer counts as the second click.
  await question.getByRole('button', { name: 'Delete from this device' }).click();
  await expect(page.getByText('Your server still has it.')).toBeVisible();

  await start(page, /^On this device and a server/);
  await fill(page, { 'Server address': server.url, Email: ACCOUNT.email, Password: ACCOUNT.password });
  await page.getByText('Works at home only.').waitFor();
  await page.getByLabel('Password').press('Enter');
  await go(page, 'Incomes');
  await expect(page.getByRole('heading', { name: 'Not sent yet' })).toBeVisible();
});

const connect = async (page: Page, url: string) => {
  await start(page, /^On this device and a server/);
  await fill(page, { 'Server address': url, Email: ACCOUNT.email, Password: ACCOUNT.password });
  await page.getByText('Works at home only.').waitFor();
  await page.getByLabel('Password').press('Enter');
};
const PASSWORD = 'Your password for this account';

test('deletes only from the server, and then also here', async ({ tab: page, server }) => {
  await seed(server, sampleYear(year));
  const device = await asDevice(page);
  await page.goto(server.url);
  await connect(page, server.url);
  await go(page, 'Settings');
  await expect(status(page)).toHaveText('Synced');
  await click(page, 'Delete data');
  await page.getByRole('radio', { name: 'Only from the server' }).click();
  await click(page, 'Continue');
  const question = page.getByRole('dialog', { name: 'Delete your data from the server?' });
  const yes = question.getByRole('button', { name: 'Delete from the server' });
  await expect(yes).toBeDisabled();
  await question.getByLabel(PASSWORD).fill('wrong');
  await expect(yes).toBeEnabled();
  await yes.click();
  await expect(question.getByRole('alert')).toHaveText('Nothing was deleted. The password is wrong.');
  await question.getByLabel(PASSWORD).fill(ACCOUNT.password);
  await yes.click();
  await expect(page.getByText('This device still has it.')).toBeVisible();
  await expect(status(page)).toHaveText('Only on this device');
  expect(await server.query('SELECT 1 FROM changes')).toHaveLength(0);
  await go(page, 'Incomes');
  await expect(page.getByRole('heading', { name: 'Northwind' })).toBeVisible();

  // Connecting puts the copy back.
  await go(page, 'Settings');
  await click(page, 'Connect to a server');
  await fill(page, { 'Server address': server.url, Email: ACCOUNT.email, Password: ACCOUNT.password });
  await page.getByText('Works at home only.').waitFor();
  await page.getByLabel('Password').press('Enter');
  await expect(status(page)).toHaveText('Synced');
  await expect(page.getByText('This device still has it.')).toHaveCount(0);

  await click(page, 'Delete data');
  await page.getByRole('radio', { name: 'From both' }).click();
  await click(page, 'Continue');
  const both = page.getByRole('dialog', { name: 'Delete your data here and on the server?' });
  await both.getByRole('button', { name: 'Save a backup first' }).click();
  await expect(both.getByRole('status')).toHaveText('Check that the backup file is where you saved it.');
  expect(device.saved).toHaveLength(1);
  await both.getByLabel(PASSWORD).fill(ACCOUNT.password);
  await both.getByRole('button', { name: 'Delete from both' }).click();
  await expect(page.getByText('Your data is deleted from this device and the server.')).toBeVisible();
  expect(await server.query('SELECT 1 FROM changes')).toHaveLength(0);
  await start(page, /^Only on this device/);
  await go(page, 'Incomes');
  await expect(page.getByRole('heading', { name: 'Northwind' })).toHaveCount(0);
});

test('a browser deletes from the server, and the account stays', async ({ tab: page, server }) => {
  await seed(server, sampleYear(year));
  await page.goto(`${server.url}/settings`);
  await click(page, 'Delete data');
  const question = page.getByRole('dialog', { name: 'Delete your data from the server?' });
  const file = page.waitForEvent('download');
  await question.getByRole('button', { name: 'Save a backup first' }).click();
  await file;
  await question.getByLabel(PASSWORD).fill(ACCOUNT.password);
  await question.getByRole('button', { name: 'Delete from the server' }).click();
  await expect(title(page, 'Sign in')).toBeVisible();
  await expect(page.getByText('Your data is deleted from the server. Your account is still here.')).toBeVisible();
  await fill(page, { Email: ACCOUNT.email, Password: ACCOUNT.password });
  await click(page, 'Sign in');
  await go(page, 'Incomes');
  await expect(title(page, 'Incomes')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Northwind' })).toHaveCount(0);
});
