import type { Page } from '@playwright/test';

import { expect, test, withFinger } from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const color = (page: Page, name: string, property: string) =>
  button(page, name).evaluate((element, property) => getComputedStyle(element).getPropertyValue(property), property);

test.beforeEach(async ({ tab: page, server }) => {
  await page.goto(`${server.url}/components`);
  await page.getByRole('heading', { name: 'Components' }).waitFor({ timeout: 15_000 });
});

test('light and dark follow the system until one is chosen, and the accent can change', async ({ tab: page }) => {
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(background).toBe('rgb(17, 17, 18)');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(background).toBe('rgb(244, 244, 245)');
  await button(page, 'Dark').click();
  await expect.poll(background).toBe('rgb(17, 17, 18)');
  await expect(button(page, 'Dark')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'System')).toHaveAttribute('aria-pressed', 'false');

  await button(page, 'Light').click();
  expect(await color(page, 'New stream', 'background-color')).toBe('rgb(31, 95, 208)');
  await button(page, 'Yellow').click();
  await expect.poll(() => color(page, 'New stream', 'background-color')).toBe('rgb(242, 188, 12)');
});

const screens = [
  { width: 320, finger: true, least: 44 },
  { width: 390, finger: true, least: 44 },
  { width: 1280, finger: true, least: 44 },
  { width: 1280, finger: false, least: 35 },
];
for (const { width, finger, least } of screens) {
  test(`at ${width}px with a ${finger ? 'finger' : 'mouse'} everything fits, and everything to tap is at least ${least}px high`, async ({ tab: page }) => {
    await page.setViewportSize({ width, height: 800 });
    if (finger) await withFinger(page);
    // The layout follows the new width a moment later.
    await expect(async () => {
      const problems = await page.evaluate((least) => {
        const all = [...document.querySelectorAll<HTMLElement>('button, input, select, [role=button], [role=checkbox]')];
        const small = all.filter((element) => element.getBoundingClientRect().height < least);
        const outside = [...document.querySelectorAll<HTMLElement>('#root *')].filter((element) => element.getBoundingClientRect().right > innerWidth + 1);
        return { count: all.length, small: small.map((element) => element.outerHTML), outside: outside.map((element) => element.textContent) };
      }, least);
      expect(problems.count).toBeGreaterThan(30);
      expect(problems).toMatchObject({ small: [], outside: [] });
    }).toPass({ timeout: 5_000 });
  });
}

test('everything works from the keyboard, and shows where the focus is', async ({ tab: page, browserName }) => {
  // Safari moves to buttons with Tab only when that is turned on in its settings, so focus is set here.
  const save = button(page, 'Issue in Fakturoid');
  await save.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect(page.getByText('Pressed 2 times')).toBeVisible();
  if (browserName === 'chromium') {
    await page.keyboard.press('Tab');
    await expect(button(page, 'Cancel')).toBeFocused();
    expect(await color(page, 'Cancel', 'outline')).toContain('3px');
    await page.keyboard.press('Tab');
    // The switched off button is skipped.
    await expect(button(page, 'Add income')).toBeFocused();
  }

  const box = page.getByRole('checkbox', { name: 'Reaches my bank', exact: true });
  await box.focus();
  await page.keyboard.press('Space');
  await expect(box).toBeChecked();
  await page.keyboard.press('Enter');
  await expect(box).not.toBeChecked();
});

test('a dialog holds the keyboard until it is answered', async ({ tab: page }) => {
  const open = button(page, 'Open a dialog');
  await open.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Save your changes?' });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
});

test('fields say what they are and what is wrong', async ({ tab: page }) => {
  const server = page.getByRole('textbox', { name: 'Server address' });
  await expect(server).toHaveAttribute('aria-invalid', 'true');
  await expect(server).toHaveAccessibleDescription('Start with https://');
  await server.fill('https://love.example.com');
  await expect(page.getByText('Start with https://')).toHaveCount(0);
  await expect(server).not.toHaveAttribute('aria-invalid', 'true');

  await button(page, 'Insert performance').click();
  await expect(page.getByLabel('Formula', { exact: true })).toHaveValue('base * 3 * target performance');
  await expect(page.getByLabel('Move, Kč')).not.toBeEditable();
  await page.getByLabel('To', { exact: true }).selectOption('March 2028');
  await expect(page.getByLabel('To', { exact: true })).toHaveValue('2028-03');
});

test('a field being edited has an accent outline, and only that', async ({ tab: page }) => {
  const edges = (label: string) =>
    page.getByLabel(label, { exact: true }).evaluate((element) => {
      const { borderColor, outlineStyle, outlineWidth, outlineColor } = getComputedStyle(element);
      // The browser's own outline is "auto". It is drawn even with a width of 0.
      const none = outlineStyle === 'none' || (outlineStyle !== 'auto' && outlineWidth === '0px');
      return { border: borderColor, outline: none ? 'none' : `${outlineWidth} ${outlineStyle} ${outlineColor}` };
    });
  await page.getByLabel('Name', { exact: true }).click();
  await expect.poll(() => edges('Name')).toEqual({ border: 'rgb(31, 95, 208)', outline: 'none' });
  await page.getByLabel('To', { exact: true }).focus();
  await expect.poll(async () => (await edges('To')).outline).toBe('2px solid rgb(31, 95, 208)');
  expect((await edges('Name')).border).toBe('rgb(239, 239, 241)');
});

test('a switched off button does nothing', async ({ tab: page }) => {
  await button(page, 'Switched off').click({ force: true });
  await expect(page.getByText('Pressed 0 times')).toBeVisible();
});

test('the fonts come from the app', async ({ tab: page }) => {
  await expect
    .poll(() => page.evaluate(() => [...document.fonts].filter((font) => font.status === 'loaded').map((font) => font.family.replaceAll('"', '')).sort()))
    .toEqual(['Figtree_400Regular', 'Figtree_600SemiBold', 'Figtree_700Bold', 'JetBrainsMono_400Regular']);
});
