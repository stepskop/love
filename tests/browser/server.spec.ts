// The admin's page with the users and invites, and what an invited person sees.
import type { Page } from '@playwright/test';

import { ACCOUNT, type TestServer } from '../server';
import { click, expect, fill, form, row, test } from './fixtures';

const OTHER = { email: 'eva@example.com', password: 'another long password' };
const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const addUser = (server: TestServer) => server.post('/admin/users', OTHER, server.signedIn);
const invite = async (server: TestServer, body: object = {}) => (await (await server.post('/admin/invites', body, server.signedIn)).json()).added as string;

async function openServer(page: Page, server: TestServer) {
  await page.goto(server.url);
  await page.getByRole('link', { name: 'Server', exact: true }).click({ timeout: 15_000 });
  await expect(title(page, 'Server')).toBeVisible();
}

test('the admin adds a user, changes their password and deletes them', async ({ tab: page, server }) => {
  await openServer(page, server);
  await expect(row(page, ACCOUNT.email)).toContainText('You, the admin');

  await click(page, 'Add user');
  const add = form(page, 'New user');
  await add.getByRole('button', { name: 'Add user' }).click();
  await expect(add.getByRole('alert')).toHaveCount(2);
  await fill(page, { Email: ACCOUNT.email });
  await click(page, 'Suggest a password');
  const password = await add.getByLabel('Password', { exact: true }).inputValue();
  expect(password).toMatch(/^[a-z]+(-[a-z]+){3}$/);
  await add.getByRole('button', { name: 'Add user' }).click();
  await expect(add.getByRole('alert')).toHaveText('This was not saved. There already is an account with this email.');
  await fill(page, { Email: OTHER.email });
  await add.getByRole('button', { name: 'Add user' }).click();
  await expect(add).toBeHidden();
  await expect(row(page, OTHER.email)).toContainText('Not signed in yet');
  await expect(row(page, OTHER.email)).toContainText('Added');
  expect((await server.post('/session', { email: OTHER.email, password })).status).toBe(200);

  await row(page, OTHER.email).click();
  await fill(page, { 'New password': OTHER.password });
  await click(page, 'Change password');
  await expect(row(page, OTHER.email)).toContainText('Password changed');
  await expect(row(page, OTHER.email)).toContainText('Last used today');
  expect((await server.post('/session', OTHER)).status).toBe(200);

  await row(page, OTHER.email).click();
  await click(page, `Delete ${OTHER.email}`);
  const question = page.getByRole('dialog', { name: `Delete ${OTHER.email}?` });
  await question.getByRole('button', { name: 'Cancel' }).click();
  await click(page, `Delete ${OTHER.email}`);
  await question.getByRole('button', { name: 'Delete user' }).click();
  await expect(question).toBeHidden();
  await expect(row(page, OTHER.email)).toHaveCount(0);
  expect((await server.post('/session', OTHER)).status).toBe(401);
});

test('the admin can change their own password and stays signed in, but can’t delete themselves', async ({ tab: page, server }) => {
  await openServer(page, server);
  await row(page, ACCOUNT.email).click();
  await expect(form(page, ACCOUNT.email).getByRole('button', { name: /^Delete/ })).toHaveCount(0);
  await fill(page, { 'New password': 'a new long password' });
  await click(page, 'Change password');
  await expect(row(page, ACCOUNT.email)).toContainText('Password changed');
  await page.reload();
  await expect(row(page, ACCOUNT.email)).toBeVisible();
});

test('what is typed is only thrown away after a question, and never saved by it', async ({ tab: page, server }) => {
  await openServer(page, server);
  await click(page, 'Add user');
  await fill(page, { Email: OTHER.email });
  await click(page, 'Close');
  const question = page.getByRole('dialog', { name: 'Discard what you typed?' });
  await question.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByLabel('Email')).toHaveValue(OTHER.email);
  await click(page, 'Close');
  await question.getByRole('button', { name: 'Discard' }).click();
  await expect(form(page, 'New user')).toBeHidden();
  await expect(row(page, OTHER.email)).toHaveCount(0);
});

test('an invite for one email leads to an account', async ({ tab: page, server, browser }) => {
  await openServer(page, server);
  await click(page, 'Create invite');
  await fill(page, { Email: OTHER.email });
  await form(page, 'New invite').getByRole('button', { name: 'Create invite' }).click();
  const created = form(page, 'Invite');
  const link = await created.getByText('/invite/').innerText();
  expect(link).toMatch(new RegExp(`^${server.url}/invite/[\\w-]{22}$`));
  await created.getByRole('button', { name: 'Copy link' }).click();
  await expect(created.getByRole('button', { name: 'Copied' })).toBeVisible();
  await click(page, 'Close');
  await expect(row(page, OTHER.email)).toContainText('Show link');
  await expect(row(page, OTHER.email)).toContainText('Created');

  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const guest = await context.newPage();
  await guest.goto(link);
  await expect(title(guest, 'Create an account')).toBeVisible({ timeout: 15_000 });
  await expect(guest.getByText(`You are invited to Love at localhost:${server.port}.`)).toBeVisible();
  await expect(guest.getByText('The invite is for this email.')).toBeVisible();
  await guest.getByLabel('Password').fill(OTHER.password);
  await click(guest, 'Create account');
  await expect(title(guest, 'Overview')).toBeVisible();
  await expect(guest).toHaveURL(`${server.url}/`);
  // Only the admin has the page.
  await expect(guest.getByRole('link', { name: 'Settings' })).toBeVisible();
  await expect(guest.getByRole('link', { name: 'Server' })).toHaveCount(0);
  await guest.goto(`${server.url}/server`);
  await expect(title(guest, 'Overview')).toBeVisible();
  await context.close();

  // The page asks again when it is opened.
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('link', { name: 'Server', exact: true }).click();
  await expect(row(page, OTHER.email)).toContainText('Last used today');
  await expect(page.getByText('Works until')).toHaveCount(0);
});

test('an invite for anyone can be removed and brought back', async ({ tab: page, server }) => {
  const code = await invite(server);
  // As on a home server without https.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
    document.addEventListener('copy', () => (document.title = (document.activeElement as HTMLTextAreaElement).value));
  });
  await openServer(page, server);
  await row(page, 'Anyone with the link').click();
  await click(page, 'Copy link');
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  await expect(page).toHaveTitle(`${server.url}/invite/${code}`);
  await click(page, 'Remove the invite');
  await expect(page.getByText('The invite was removed. Its link no longer works.')).toBeVisible();
  await expect(row(page, 'Anyone with the link')).toHaveCount(0);
  expect((await fetch(`${server.url}/api/v1/invites/${code}`)).status).toBe(404);
  await click(page, 'Undo');
  await expect(row(page, 'Anyone with the link')).toBeVisible();
  expect((await fetch(`${server.url}/api/v1/invites/${code}`)).status).toBe(200);
});

test.describe('without being signed in', () => {
  test.use({ signedIn: false });
  test.beforeEach(async ({ server }) => {
    server.token = (await (await server.post('/account', { ...ACCOUNT, device: true })).json()).token;
  });

  test('anyone with the link chooses their own email', async ({ tab: page, server }) => {
    await page.goto(`${server.url}/invite/${await invite(server)}`);
    await fill(page, { Email: OTHER.email, Password: OTHER.password });
    await click(page, 'Create account');
    await expect(title(page, 'Overview')).toBeVisible();
  });

  test('someone with an account can sign in instead', async ({ tab: page, server }) => {
    await page.goto(`${server.url}/invite/${await invite(server)}`);
    await click(page, 'I already have an account');
    await fill(page, { Email: ACCOUNT.email, Password: ACCOUNT.password });
    await click(page, 'Sign in');
    await expect(title(page, 'Overview')).toBeVisible();
  });

  test('a used or removed invite says so', async ({ tab: page, server }) => {
    await page.goto(`${server.url}/invite/gone`);
    await expect(title(page, 'This invite no longer works')).toBeVisible();
    await click(page, 'Sign in');
    await expect(title(page, 'Sign in')).toBeVisible();
    await expect(page.getByLabel('Email')).toBeVisible();
  });
});

test('the admin who opens an invite is told to sign out first', async ({ tab: page, server }) => {
  await page.goto(`${server.url}/invite/${await invite(server)}`);
  await expect(title(page, 'You already have an account')).toBeVisible({ timeout: 15_000 });
  await click(page, 'Sign out');
  await expect(title(page, 'Create an account')).toBeVisible();
});

test('without a connection, the page says so and keeps what is there', async ({ tab: page, server }) => {
  await addUser(server);
  await openServer(page, server);
  await expect(row(page, OTHER.email)).toBeVisible();
  await page.route('**/api/v1/admin**', (route) => route.abort());
  await row(page, OTHER.email).click();
  await fill(page, { 'New password': 'a new long password' });
  await click(page, 'Change password');
  await expect(form(page, OTHER.email).getByRole('alert')).toHaveText('This was not saved. There is no connection to the server. Try again later.');
  await expect(page.getByLabel('New password')).toHaveValue('a new long password');
});

test.describe('on a phone', () => {
  test('it opens from Settings, and goes back there', async ({ browser, server }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 780 }, reducedMotion: 'reduce' });
    await context.addCookies([{ name: 'love_session', value: server.token, url: server.url, httpOnly: true, sameSite: 'Strict' }]);
    const page = await context.newPage();
    await page.goto(server.url);
    const settings = page.getByRole('link', { name: 'Settings' });
    await settings.click({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Server Users and invites' }).click();
    await expect(title(page, 'Server')).toBeVisible();
    await expect(settings).toHaveAttribute('aria-current', 'true');
    await page.getByRole('button', { name: 'Back to Settings' }).click();
    await expect(title(page, 'Settings')).toBeVisible();
    await expect(settings).toHaveAttribute('aria-current', 'page');
    await context.close();
  });
});
