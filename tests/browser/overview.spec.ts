import type { Page } from '@playwright/test';

import type { TestServer } from '../server';
import { answer, click, expect, fill, sampleYear, seed, test } from './fixtures';

// These run in the real current year, so the plan is for this year or, in December, the next one.
const now = new Date();
const year = now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
const kc = (text: string) => `${text.replaceAll(' ', '\u00a0')}\u00a0Kč`;

async function open(page: Page, server: TestServer) {
  await seed(server, sampleYear(year));
  await page.goto(server.url);
  await expect(page.getByText('Free money at the end of').first()).toBeVisible({ timeout: 15_000 });
}
const column = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}, (projected )?free money`) });
/** A line of where the money goes. */
const line = (page: Page, name: string) => page.getByText(name, { exact: true }).first().locator('..');

test('free money, and where a month and a year go', async ({ tab: page, server }) => {
  await open(page, server);
  await column(page, 'December').click();
  await expect(page.getByText('Free money at the end of December', { exact: true })).toBeVisible();
  await expect(column(page, 'December')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(kc('747 568'), { exact: true })).toBeVisible();
  await expect(line(page, 'Reaches your bank')).toContainText(kc('22 000'));
  await expect(page.getByText('Taken from free money').locator('..')).toContainText(kc('−26 661'));
  await expect(line(page, `Postponed to ${year + 1}`)).toContainText(kc('103 000'));
  await expect(page.getByText('More goes out than comes in, so your free money covers the difference.')).toBeVisible();

  // All columns fit on a wide screen.
  const box = (await column(page, 'December').boundingBox())!;
  const card = (await page.getByText('Where December goes').boundingBox())!;
  expect(box.x + box.width).toBeLessThan(card.x);

  await column(page, 'January').click();
  await expect(line(page, 'Reaches your bank')).toContainText(`+${kc('145 500')}`);
  await expect(line(page, 'On the invoice only')).toContainText(kc('8 000'));
  await expect(page.getByText(`Taxes ${kc('9 661')}, regular ${kc('39 000')}`)).toBeVisible();
  await expect(page.getByText('More goes out than comes in')).toHaveCount(0);
  await expect(page.getByText('Added to free money').locator('..')).toContainText(kc('96 839'));

  // By year. The other ranges start this month, so what they have depends on the day.
  await click(page, 'Choose months');
  await page.getByLabel('To', { exact: true }).selectOption(`${year + 2}-12`);
  await expect(page.getByText(`Free money at the end of ${year}`, { exact: true })).toBeVisible();
  await expect(page.getByText('this is a projection')).toBeVisible();
  await expect(page.getByText(`Taxes ${kc('115 932')}, regular ${kc('468 000')}`)).toBeVisible();
  await expect(page.getByText('Plan', { exact: true })).toBeVisible();
  await expect(page.getByText('Projected', { exact: true })).toBeVisible();
  await column(page, String(year + 2)).click();
  await expect(page.getByText('After taxes and expenses, projected', { exact: true })).toBeVisible();
  await expect(column(page, String(year + 2))).toBeVisible();

  await page.getByText('Lowest in this range').hover(); // Away from the chart.
  await page.getByLabel('From').selectOption(`${year + 1}-02`);
  await page.getByLabel('To', { exact: true }).selectOption(`${year + 1}-04`);
  await expect(page.getByText(`Free money at the end of February ${year + 1}`, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /free money/ })).toHaveCount(3);
});

test('the range goes back and ahead from this month', async ({ tab: page, server }) => {
  await open(page, server);
  const columns = page.getByRole('button', { name: /free money/ });
  await expect(columns).toHaveCount(12);
  await click(page, 'Next 6 months');
  await expect(page.getByRole('button', { name: 'Next 6 months' })).toHaveAttribute('aria-pressed', 'true');
  await expect(columns).toHaveCount(6);
  await click(page, 'Next 12 months');
  await expect(columns).toHaveCount(12);
  await click(page, 'Next 10 years');
  await expect(columns).toHaveCount(now.getMonth() === 0 || now.getMonth() === 11 ? 10 : 11);

  await click(page, 'Last 12 months');
  if (year > now.getFullYear()) {
    // The chart stays without data, and the ranges stay in their place.
    const place = await page.getByRole('button', { name: 'Last 12 months' }).boundingBox();
    await expect(page.getByText('Nothing to show yet')).toBeVisible();
    await expect(page.getByText(`Your plan starts in January ${year}.`)).toBeVisible();
    await click(page, `All of ${year}`);
    await expect(columns).toHaveCount(12);
    const before = await page.getByRole('button', { name: 'Last 12 months' }).boundingBox();
    expect(Math.abs(before!.y - place!.y)).toBeLessThan(4);
  } else {
    await expect(columns).toHaveCount(now.getMonth() + 1);
  }
});

test('pointing at a month shows it, and a click keeps it', async ({ tab: page, server }) => {
  await open(page, server);
  const end = (name: string) => page.getByText(`Free money at the end of ${name}`, { exact: true });
  await column(page, 'January').click();
  await column(page, 'April').hover();
  await expect(end('April')).toBeVisible();
  await expect(page.getByText('Where April goes')).toBeVisible();
  await expect(column(page, 'January')).toHaveAttribute('aria-pressed', 'true');
  await page.getByText('Lowest in this range').hover();
  await expect(end('January')).toBeVisible();

  await column(page, 'April').click();
  await page.getByText('Lowest in this range').hover();
  await expect(end('April')).toBeVisible();

  // A form is about the chosen month.
  await click(page, 'Add one-time expense');
  await expect(page.getByLabel('Month', { exact: true })).toHaveValue(`${year}-04`);
});

test('there is no gap between two months', async ({ tab: page, server }) => {
  await open(page, server);
  // Columns end between two pixels, where some browsers find neither of them. So each one starts a bit over the one before.
  const overlaps = await column(page, 'January').locator('..').evaluate((all) => {
    const columns = [...all.querySelectorAll(':scope > [role=button]')];
    const start = (column: Element) => Math.min(...[column, ...column.children].map((one) => one.getBoundingClientRect().left));
    return columns.slice(1).map((column, i) => columns[i]!.getBoundingClientRect().right - start(column));
  });
  expect(overlaps).toHaveLength(11);
  expect(Math.min(...overlaps)).toBeCloseTo(1, 1);

  // The mouse goes slowly from one to the next.
  await column(page, 'January').click();
  const { x, y } = (await column(page, 'June').boundingBox())!;
  for (let by = -2; by <= 2; by += 0.25) {
    await page.mouse.move(x + by, y + 100);
    await expect(page.getByText(/^Where (May|June) goes$/)).toBeVisible();
  }
  await expect(page.getByText('Where June goes')).toBeVisible();
});

test('the cards say what is left to the limit and what comes next', async ({ tab: page, server }) => {
  await open(page, server);
  await expect(page.getByText(`${kc('17 500')} left`)).toBeVisible();
  await expect(page.getByText(`with ${kc('131 500')} postponed`)).toBeVisible();
  const coming = page.getByRole('heading', { name: 'Coming up' }).locator('..');
  // During the year, the first one can be a tax or the income of a month.
  await expect(coming.getByText(/^(In|Due) /)).toHaveCount(3);
  await expect(coming).toContainText('Lumen Studio');
  await click(page, 'Review postponed income');
  await expect(page.getByRole('heading', { name: 'Postpone income' })).toBeVisible();
});

test('one-time expenses are added, changed and removed in its month', async ({ tab: page, server }) => {
  await open(page, server);
  await column(page, 'March').click();
  await click(page, 'Add one-time expense');
  await expect(page.getByLabel('Month', { exact: true })).toHaveValue(`${year}-03`);
  await fill(page, { Name: 'Car', 'Amount in Kč': '300 000' });

  await click(page, 'Close');
  await answer(page, 'Keep editing');
  await click(page, 'Save');
  // It is still about March, also when the mouse is over another month now, where the form was.
  await expect(page.getByText('Where March goes')).toBeVisible();
  await expect(page.getByText('Your free money runs out in March.')).toBeVisible();
  await expect(line(page, 'One-time expenses')).toContainText(kc('−300 000'));
  await expect(page.getByRole('button', { name: /^Car / })).toContainText(kc('300 000'));

  await page.getByRole('button', { name: /^Car / }).click();
  await fill(page, { 'Amount in Kč': '1 000' });
  await click(page, 'Save');
  await expect(page.getByText('Your free money runs out')).toBeHidden();
  await page.getByRole('button', { name: /^Car / }).click();
  await click(page, 'Remove Car');
  await expect(page.getByText('Car was removed.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Car / })).toBeHidden();
  await click(page, 'Undo');
  await expect(page.getByRole('button', { name: /^Car / })).toContainText(kc('1 000'));
});

test('free money starts from what you have', async ({ tab: page, server }) => {
  await open(page, server);
  await column(page, 'January').click();
  await click(page, 'Edit what you start with');
  await fill(page, { 'What you have in Kč': 'a lot' });
  await click(page, 'Save');
  await expect(page.getByText('Enter a number, such as')).toBeVisible();
  await fill(page, { 'What you have in Kč': '50 000' });
  await click(page, 'Save');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await expect(page.getByText(`It starts from ${kc('50 000')} on 1 January ${year}.`)).toBeVisible();
  await expect(column(page, 'January')).toHaveAccessibleName(`January, free money ${kc('146 839')}`);
  // The taxes in use are saved in the same place, and stay.
  await expect(page.getByText(`${kc('17 500')} left`)).toBeVisible();

  await page.reload();
  await expect(page.getByText(`It starts from ${kc('50 000')} on 1 January ${year}.`)).toBeVisible();
});

test('without any data it says what to do', async ({ tab: page, server }) => {
  await page.goto(server.url);
  await expect(page.getByRole('heading', { name: 'How much free money will you have?' })).toBeVisible();
  await click(page, 'Add income');
  await expect(page.getByRole('heading', { name: 'Incomes' })).toBeVisible();
});

test('on a phone the months are changed with arrows, and everything fits', async ({ tab: page, server }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, server);
  const title = (name: string) => page.getByRole('heading', { name, exact: true, level: 1 });
  await column(page, 'January').click();
  await expect(page.getByRole('button', { name: 'Nothing before' })).toBeDisabled();
  await page.getByRole('button', { name: 'February', exact: true }).click();
  await expect(title('February')).toBeVisible();
  // All twelve months fit without scrolling to the side.
  const box = (await column(page, 'December').boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(390 - 16);
  await expect(page.getByText('One-time expenses in February')).toBeVisible();

  // The ranges are under the chart in one line. Ten years are only on a computer.
  await expect(page.getByRole('button', { name: 'Next 10 years' })).toHaveCount(0);
  const ranges = page.getByRole('group', { name: 'Range' });
  const row = (await ranges.boundingBox())!;
  expect(row.y).toBeGreaterThanOrEqual(box.y + box.height);
  expect(row.height).toBe(44);
  for (const button of await ranges.getByRole('button').all()) expect((await button.boundingBox())!.width).toBeGreaterThanOrEqual(44);

  // A finger, here a mouse, slides over the columns.
  const from = (await column(page, 'February').boundingBox())!;
  await page.mouse.move(from.x + 5, from.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 5, box.y + 40, { steps: 8 });
  await expect(title('December')).toBeVisible();
  await page.mouse.move(from.x + 5, from.y + 40, { steps: 8 });
  await page.mouse.up();
  await expect(title('February')).toBeVisible();

  await click(page, 'Add one-time expense');
  await expect(page.getByLabel('Month', { exact: true })).toHaveValue(`${year}-02`);
});

test('a click on the navigation isn’t lost when the data comes during it', async ({ tab: page, server }) => {
  let answerNow = () => {};
  const held = new Promise<void>((resolve) => (answerNow = resolve));
  // The browser reads what it shows from here.
  await page.route('**/api/v1/objects/**', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(server.url);
  await expect(page.getByText('Opening your data…')).toBeVisible();
  await page.getByRole('link', { name: 'Incomes' }).hover();
  await page.mouse.down();
  answerNow();
  await expect(page.getByRole('button', { name: 'Add income' })).toBeVisible();
  await page.mouse.up();
  await expect(page).toHaveURL(`${server.url}/income`);
});

for (const { path, tile } of [
  { path: '/', tile: 'Expenses' },
  { path: '/income', tile: 'Expenses' },
  { path: '/expenses', tile: 'Incomes' },
]) {
  test(`a click on the navigation counts when the data comes during it, at ${path}`, async ({ tab: page, server }) => {
    await seed(server, sampleYear(year));
    let letThrough = () => {};
    const held = new Promise<void>((resolve) => (letThrough = resolve));
    await page.route('**/api/v1/objects/**', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(`${server.url}${path}`);
    await expect(page.getByText('Opening your data…')).toBeVisible({ timeout: 15_000 });
    await page.getByRole('link', { name: tile }).hover();
    await page.mouse.down();
    letThrough();
    await expect(page.getByText('Opening your data…')).toHaveCount(0);
    await page.mouse.up();
    await expect(page.getByRole('heading', { level: 1, name: tile })).toBeVisible();
  });
}
