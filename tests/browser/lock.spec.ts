// The app lock of the desktop app, with a made-up system behind it.
import type { Page } from '@playwright/test';

import { ACCOUNT } from '../server';
import { asDevice } from './desktop';
import { click, expect, fill, test } from './fixtures';

const MAC = { system: 'mac', biometrics: 'touch', code: true } as const;
const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const overview = (page: Page) => page.getByRole('link', { name: 'Settings' });
const here = (page: Page) => page.getByRole('button', { name: /^Only on this device/ }).click();
type Asks = 'Enter your PIN' | 'Choose a PIN' | 'Type it again';
/** Types it as a person does, without looking for a field. */
const type = async (page: Page, pin: string, asks: Asks = 'Enter your PIN') => {
  await expect(title(page, asks)).toBeVisible();
  await page.keyboard.type(pin);
};
const choose = async (page: Page, pin: string) => {
  await type(page, pin, 'Choose a PIN');
  await type(page, pin, 'Type it again');
};
const card = (page: Page) => page.getByLabel('Unlock with');

/** Starts with the lock on, as the setup turns it on. */
async function locked(page: Page, url: string, way: 'device' | 'pin', owner: Parameters<typeof asDevice>[1] = { owner: MAC }) {
  const device = await asDevice(page, owner);
  await page.goto(url);
  await here(page);
  await expect(title(page, 'Lock Love?')).toBeVisible();
  if (way === 'device') await click(page, 'Turn on the lock');
  else {
    const both = page.getByRole('radio', { name: /or a PIN for Love/ });
    if (await both.count()) await both.click();
    await click(page, 'Choose a PIN');
    await choose(page, '1234');
  }
  await expect(overview(page)).toBeVisible();
  return device;
}

test('the setup asks once, and “Not now” changes nothing', async ({ tab: page, server }) => {
  const device = await asDevice(page, { owner: MAC });
  await page.goto(server.url);
  await here(page);
  await expect(title(page, 'Lock Love?')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Touch ID or your Mac’s password' })).toBeChecked();
  await page.reload();
  await click(page, 'Not now');
  await expect(overview(page)).toBeVisible();
  await page.reload();
  await expect(overview(page)).toBeVisible();
  await expect(title(page, 'Lock Love?')).toHaveCount(0);
  expect(device.asked).toEqual([]);
});

test('Touch ID opens Love, and after Cancel there is a button', async ({ tab: page, server }) => {
  const device = await locked(page, server.url, 'device');
  device.answerWith('no');
  await page.reload();
  await expect(title(page, 'Love is locked')).toBeVisible();
  await expect.poll(() => device.asked).toEqual([{ reason: 'show your data', onlyBiometrics: false }]);
  await expect(overview(page)).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(title(page, 'Love is locked')).toBeVisible();
  device.answerWith('yes');
  await click(page, 'Unlock with Touch ID');
  await expect(overview(page)).toBeVisible();
  await expect(title(page, 'Love is locked')).toHaveCount(0);
});

test('a PIN opens Love, and wrong ones have to wait, also after starting again', async ({ tab: page, server }) => {
  const device = await locked(page, server.url, 'pin');
  device.answerWith('no');
  await page.clock.install();
  await page.reload();
  await expect(title(page, 'Enter your PIN')).toBeVisible();
  await expect(page.getByLabel('PIN', { exact: true })).toBeFocused();
  for (const left of ['4 tries', '3 tries', '2 tries', '1 try']) {
    await type(page, '9999');
    await expect(page.getByRole('alert')).toHaveText(`Wrong PIN, ${left} left`);
  }
  await type(page, '9999');
  await expect(page.getByRole('alert')).toContainText('Too many wrong PINs. Try again in 1 minute.');
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Too many wrong PINs.');
  await expect(page.getByLabel('PIN', { exact: true })).not.toBeEditable();
  await page.clock.fastForward(61_000);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await type(page, '1234');
  await expect(overview(page)).toBeVisible();
});

test('choosing a PIN starts again when the two aren’t the same', async ({ tab: page, server }) => {
  const device = await asDevice(page, { owner: { system: 'linux', code: false } });
  await page.goto(server.url);
  await here(page);
  await expect(page.getByRole('radio')).toHaveCount(0);
  await click(page, 'Choose a PIN');
  await type(page, '1234', 'Choose a PIN');
  await type(page, '1235', 'Type it again');
  await expect(page.getByRole('alert')).toHaveText('The two weren’t the same. Try again.');
  await choose(page, '0000');
  await expect(overview(page)).toBeVisible();
  expect(device.secrets.get('love-pin')).toBe('0000');
});

test('locks again over an open form, which keeps what was typed', async ({ tab: page, server }) => {
  await page.clock.install();
  const device = await locked(page, server.url, 'pin');
  await page.getByRole('link', { name: 'Incomes' }).click();
  await click(page, 'New income');
  const form = page.getByRole('dialog', { name: 'New income' });
  await form.getByLabel('Name').fill('Half typed');
  await page.clock.fastForward(14 * 60_000);
  await expect(title(page, 'Enter your PIN')).toHaveCount(0);
  await page.clock.fastForward(16 * 60_000);
  await expect(title(page, 'Enter your PIN')).toBeVisible();
  // Nobody is there, so Touch ID doesn't ask by itself.
  expect(device.asked).toEqual([]);
  await expect(page.getByLabel('PIN', { exact: true })).toBeFocused();
  await type(page, '1234');
  await expect(title(page, 'Enter your PIN')).toHaveCount(0);
  await expect(form.getByLabel('Name')).toHaveValue('Half typed');
});

test('Settings change the lock, and first ask who this is', async ({ tab: page, server }) => {
  const device = await asDevice(page, { owner: MAC });
  await page.goto(server.url);
  await here(page);
  await click(page, 'Not now');
  await overview(page).click();
  const on = page.getByRole('checkbox', { name: /^Lock the app/ });
  await expect(on).not.toBeChecked();
  await on.click();
  await expect(on).toBeChecked();
  expect(device.asked).toEqual([]);
  await expect(page.getByLabel('Lock again when you don’t use Love')).toHaveValue(String(15 * 60_000));

  device.answerWith('no');
  await on.click();
  await expect.poll(() => device.asked.length).toBe(1);
  await expect(on).toBeChecked();

  device.answerWith('yes');
  await card(page).selectOption({ label: 'Only a PIN for Love' });
  await expect(title(page, 'Choose a PIN')).toBeVisible();
  await click(page, 'Back');
  await expect(card(page)).toHaveValue('device');
  await card(page).selectOption({ label: 'Only a PIN for Love' });
  await choose(page, '1234');
  await expect(card(page)).toHaveValue('pin');

  await click(page, 'Change PIN');
  await expect(title(page, 'Enter your PIN')).toBeVisible();
  await type(page, '1234');
  await choose(page, '5678');
  await expect.poll(() => device.secrets.get('love-pin')).toBe('5678');

  await on.click();
  await click(page, 'Cancel');
  await expect(on).toBeChecked();
  await on.click();
  await type(page, '5678');
  await expect(on).not.toBeChecked();
  expect(device.secrets.has('love-pin')).toBe(false);
  await page.reload();
  await expect(on).not.toBeChecked();
});

test('a forgotten PIN: the password of the Mac lets choose a new one', async ({ tab: page, server }) => {
  const device = await locked(page, server.url, 'pin');
  device.answerWith('no');
  await page.reload();
  await click(page, 'Forgot your PIN?');
  await expect(page.getByText('Your Mac’s password lets you choose a new PIN. Nothing gets deleted.')).toBeVisible();
  await click(page, 'Use your Mac’s password');
  await expect(title(page, 'Choose a PIN')).toHaveCount(0);
  device.answerWith('yes');
  await click(page, 'Use your Mac’s password');
  await choose(page, '2222');
  await expect(overview(page)).toBeVisible();
  expect(device.secrets.get('love-pin')).toBe('2222');
});

test('a forgotten PIN: with a server, only the password of the same account helps', async ({ tab: page, server }) => {
  const device = await asDevice(page, { owner: { system: 'linux', code: false } });
  await page.goto(server.url);
  await page.getByRole('button', { name: /^On this device and a server/ }).click();
  await fill(page, { 'Server address': server.url, Email: ACCOUNT.email, Password: ACCOUNT.password });
  await page.getByText('Works at home only.').waitFor();
  await page.getByLabel('Password').press('Enter');
  await click(page, 'Choose a PIN');
  await choose(page, '1234');
  await expect(overview(page)).toBeVisible();
  const session = device.secrets.get('love-session');
  await page.reload();
  await click(page, 'Forgot your PIN?');
  await click(page, 'Sign in');
  await expect(page.getByText(ACCOUNT.email)).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveCount(0);
  await fill(page, { Password: 'not the password' });
  await click(page, 'Sign in');
  await expect(page.getByRole('alert')).toHaveText('The email or the password is wrong.');
  await fill(page, { Password: ACCOUNT.password });
  await click(page, 'Sign in');
  await choose(page, '4321');
  await expect(overview(page)).toBeVisible();
  expect(device.secrets.get('love-pin')).toBe('4321');
  expect(device.secrets.get('love-session')).toBe(session);
});

test('a forgotten PIN: with nothing else, everything is deleted and the lock too', async ({ tab: page, server }) => {
  const device = await locked(page, server.url, 'pin', { owner: { system: 'linux', code: false } });
  await page.reload();
  await click(page, 'Forgot your PIN?');
  await click(page, 'Delete everything');
  await expect(page.getByText('gone for good')).toBeVisible();
  await click(page, 'Delete everything');
  await expect(title(page, 'Where should your data live?')).toBeVisible();
  expect(device.secrets.has('love-pin')).toBe(false);
  await here(page);
  await expect(title(page, 'Lock Love?')).toBeVisible();
});

test('there is no lock in a browser', async ({ tab: page, server }) => {
  await page.goto(`${server.url}/settings`);
  await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'App lock' })).toHaveCount(0);
});
