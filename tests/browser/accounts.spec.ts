// Creating an account, signing in and out, and what happens when a session ends while the app is open.
import type { Page } from '@playwright/test';

import { ACCOUNT } from '../server';
import { addStream, click, expect, fill, open, test } from './fixtures';

const signIn = async (page: Page, { email, password } = ACCOUNT) => {
  await fill(page, { Email: email, Password: password });
  await click(page, 'Sign in');
};
const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });

test.describe('without an account', () => {
  test.use({ signedIn: false });

  test('the first person creates it, signs out and in again', async ({ tab: page, server }) => {
    await page.goto(`${server.url}/settings`);
    await expect(title(page, 'Create an account')).toBeVisible();
    await expect(page.getByText('The first one is yours.')).toBeVisible();
    const create = page.getByRole('button', { name: 'Create account' });
    await expect(page.getByLabel('Email')).toBeFocused();
    await fill(page, { Email: ACCOUNT.email, Password: 'too short' });
    await expect(create).toBeDisabled();
    await fill(page, { Password: ACCOUNT.password });
    await page.getByLabel('Password').press('Enter');

    // The address that was asked for is still there.
    await expect(title(page, 'Settings')).toBeVisible();
    await expect(page.getByText(ACCOUNT.email)).toBeVisible();
    expect(await page.evaluate(() => document.cookie)).toBe('');
    await page.reload();
    await expect(page.getByText(ACCOUNT.email)).toBeVisible();

    await click(page, 'Sign out');
    await expect(title(page, 'Sign in')).toBeVisible();
    await expect(page.getByText(ACCOUNT.email)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Create an account' })).toHaveCount(0); // The server takes no others.
    await signIn(page, { ...ACCOUNT, password: 'wrong' });
    await expect(page.getByRole('alert')).toHaveText('The email or the password is wrong.');
    await signIn(page);
    await expect(title(page, 'Overview')).toBeVisible();
    await expect(page).toHaveURL(`${server.url}/`);
  });

  test('password managers can fill in and save it', async ({ tab: page, server }) => {
    await page.goto(server.url);
    const form = page.locator('form');
    await expect(form.locator('input[type=email], input[inputmode=email]')).toHaveAttribute('autocomplete', 'email');
    await expect(form.locator('input[type=password]')).toHaveAttribute('autocomplete', 'new-password');
    await server.post('/account', ACCOUNT);
    await page.reload();
    await expect(form.locator('input[type=password]')).toHaveAttribute('autocomplete', 'current-password');
  });
});

test('what is typed stays when the session ends', async ({ tab: page, server }) => {
  await open(page, server);
  await click(page, 'New income');
  await fill(page, { Name: 'Northwind' });
  await server.query('DELETE FROM sessions');
  await click(page, 'Save');
  const window = page.getByRole('dialog', { name: 'Sign in again' });
  await expect(window).toBeVisible();
  await expect(window.getByLabel('Email')).toHaveValue(ACCOUNT.email);
  await window.getByLabel('Password').fill(ACCOUNT.password);
  await window.getByLabel('Password').press('Enter');
  await expect(window).toBeHidden();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Northwind');
  await click(page, 'Save');
  await expect(page.getByRole('heading', { name: 'Northwind' })).toBeVisible();
});

test('another person who signs in sees nothing of the first one', async ({ tab: page, server }) => {
  await server.stop();
  await server.start({ SIGN_UP: 'open' });
  const other = { email: 'other@example.com', password: 'another long password' };
  await server.post('/account', other);
  await open(page, server);
  await addStream(page, 'Northwind');
  await click(page, 'New income');
  await fill(page, { Name: 'Half typed' });
  await server.query('DELETE FROM sessions');
  await click(page, 'Save');
  const window = page.getByRole('dialog', { name: 'Sign in again' });
  await window.getByLabel('Email').fill(other.email);
  await window.getByLabel('Password').fill(other.password);
  await window.getByRole('button', { name: 'Sign in' }).click();
  await expect(window).toBeHidden();
  await expect(page.getByRole('button', { name: 'New income' })).toBeVisible();
  await expect(page.getByText('Northwind')).toHaveCount(0);
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue(''); // The empty form, not what was typed.
});

test('signing out in one tab reaches the others', async ({ newBrowser, server }) => {
  const context = await newBrowser();
  const [first, second] = [await context.newPage(), await context.newPage()];
  await open(first, server);
  await second.goto(`${server.url}/settings`);
  await click(second, 'Sign out');
  await expect(first.getByRole('dialog', { name: 'Sign in again' })).toBeVisible();
  await signIn(second);
  await expect(title(second, 'Overview')).toBeVisible();
  await expect(first.getByRole('dialog', { name: 'Sign in again' })).toBeHidden();
});

test('without a connection at the start, it can be tried again', async ({ tab: page, server }) => {
  let broken = true;
  await page.route('**/api/**', (route) => (broken ? route.abort() : route.continue()));
  await page.goto(`${server.url}/income`);
  await expect(page.getByText('There is no connection to the server.')).toBeVisible();
  broken = false;
  await click(page, 'Try again');
  await expect(page.getByRole('button', { name: 'New income' })).toBeVisible();
});
