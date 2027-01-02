import { randomBytes } from 'node:crypto';

import { correctionId, uuidv7, type CorrectionAmount, type Edit } from '@love/core';
import type { Locator, Page } from '@playwright/test';

import type { TestServer } from '../server';
import { addItem, addStream, answer, click, expect, fill, form, sampleYear, seed, test } from './fixtures';

// These run in the real current year, so the plan is for this year or, in December, the next one.
const now = new Date();
const year = now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
const plain = (text: string) => text.replaceAll(' ', '\u00a0');
const kc = (text: string) => `${plain(text)}\u00a0Kč`;

async function open(page: Page, server: TestServer) {
  await seed(server, sampleYear(year));
  await page.goto(server.url);
  await expect(page.getByText('Free money at the end of').first()).toBeVisible({ timeout: 15_000 });
}
const once = (name: string, amount: number, month: string): Edit => ({
  kind: 'spending_item',
  id: uuidv7(Date.now(), randomBytes(10)),
  fields: { name, group: 'Extras', currency: 'CZK', amount: { minor: amount * 100 }, schedule: { kind: 'once', month } },
});
const correction = (month: string, amount: CorrectionAmount): Edit => ({ kind: 'correction', id: correctionId(month), fields: { month, amount } });
/** The chosen month or year. */
const title = (page: Page, name: string) => page.getByRole('heading', { name, exact: true, level: 1 });
const column = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}, (projected )?free money`) });
/** A line of where the money goes. */
const line = (page: Page, name: string) => page.getByText(name, { exact: true }).first().locator('..');

test('free money, and where a month and a year go', async ({ tab: page, server }) => {
  await open(page, server);
  await column(page, 'December').click();
  await expect(title(page, 'December')).toBeVisible();
  await expect(page.getByText('Free money at the end of the month', { exact: true })).toBeVisible();
  await expect(column(page, 'December')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(kc('747 568'), { exact: true })).toBeVisible();
  await expect(line(page, 'Reaches your bank')).toContainText(kc('22 000'));
  await expect(page.getByText('Taken from free money').locator('..')).toContainText(kc('−26 661'));
  await expect(line(page, `Postponed to ${year + 1}`)).toContainText(kc('103 000'));
  await expect(page.getByText('More goes out than comes in')).toBeVisible();

  // All columns fit on a wide screen.
  const box = (await column(page, 'December').boundingBox())!;
  const card = (await page.getByText('Where it goes', { exact: true }).boundingBox())!;
  expect(box.x + box.width).toBeLessThan(card.x);

  await column(page, 'January').click();
  await expect(line(page, 'Reaches your bank')).toContainText(`+${kc('145 500')}`);
  await expect(line(page, 'On the invoice only')).toContainText(kc('8 000'));
  await expect(page.getByText(`Taxes ${plain('9 661')}, regular ${plain('39 000')}`)).toBeVisible();
  await expect(page.getByText('More goes out than comes in')).toHaveCount(0);
  await expect(page.getByText('Added to free money').locator('..')).toContainText(kc('96 839'));

  // By year. The other ranges start this month, so what they have depends on the day.
  await click(page, 'Choose months');
  await page.getByLabel('To', { exact: true }).selectOption(`${year + 2}-12`);
  await expect(title(page, String(year))).toBeVisible();
  await expect(page.getByText('Paler years are a projection that repeats your regular income, taxes and expenses.')).toBeVisible();
  await expect(page.getByText(`Taxes ${plain('115 932')}, regular ${plain('468 000')}`)).toBeVisible();
  await column(page, String(year + 2)).click();
  await expect(page.getByText('After taxes and expenses, projected', { exact: true })).toBeVisible();
  await expect(page.getByText('Projected from your regular plan')).toBeVisible();
  await expect(column(page, String(year + 2))).toBeVisible();

  await page.getByText('Lowest in this range').hover(); // Away from the chart.
  await page.getByLabel('From', { exact: true }).selectOption(`${year + 1}-02`);
  await page.getByLabel('To', { exact: true }).selectOption(`${year + 1}-04`);
  await expect(title(page, `February ${year + 1}`)).toBeVisible();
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

  // Also the months before the plan. They are counted back, and the one before January has what there was.
  await click(page, 'Last 12 months');
  await expect(columns).toHaveCount(12);
  await column(page, `December ${year - 1}`).click();
  await expect(page.getByText('After taxes and expenses, counted back', { exact: true })).toBeVisible();
  await expect(page.getByText('Counted back from what you had')).toBeVisible();
});

test('pointing at a month shows it, and a click keeps it', async ({ tab: page, server }) => {
  await open(page, server);
  await column(page, 'January').click();
  await column(page, 'April').hover();
  await expect(title(page, 'April')).toBeVisible();
  await expect(page.getByText('One-time expenses in April')).toBeVisible();
  await expect(column(page, 'January')).toHaveAttribute('aria-pressed', 'true');
  await page.getByText('Lowest in this range').hover();
  await expect(title(page, 'January')).toBeVisible();

  await column(page, 'April').click();
  await page.getByText('Lowest in this range').hover();
  await expect(title(page, 'April')).toBeVisible();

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
    await expect(page.getByRole('heading', { name: /^(May|June)$/, level: 1 })).toBeVisible();
  }
  await expect(title(page, 'June')).toBeVisible();
});

test('nothing moves when the month changes, also over its income and with many one-time expenses', async ({ tab: page, server }) => {
  await seed(server, [
    ...sampleYear(year),
    once('Bike', 40_000, `${year}-07`), once('Tent', 6_000, `${year}-07`), once('Shoes', 3_000, `${year}-07`), once('Sofa', 120_000, `${year}-02`),
  ]);
  await page.goto(server.url);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(column(page, 'January')).toBeVisible({ timeout: 15_000 });
    const places = new Set<string>();
    for (const month of ['January', 'February', 'April', 'July', 'December']) {
      await column(page, month).click();
      await expect(title(page, month)).toBeVisible();
      const top = async (one: Locator) => (await one.boundingBox())!.y;
      const from = await top(title(page, month));
      const parts = [page.getByText(/^(Added to|Taken from) free money$/), page.getByText(/^One-time expenses in /), page.getByText('Add one-time expense'), page.getByText('Correction', { exact: true })];
      places.add((await Promise.all(parts.map(top))).map((y) => Math.round(y - from)).join(' '));
    }
    expect([...places]).toHaveLength(1);
  }
});

test('nothing moves when the range changes, also into a projection and to own months', async ({ tab: page, server }) => {
  test.slow();
  // With investing, so that the lines are at their longest, and free money that runs out in some ranges.
  const autoInvest = { currency: 'CZK', monthly: 24_470_00, day: 5, invested: { minor: 98_000_00, on: `${year - 1}-12-01` }, goal: 10_000_000_00, until: `${year + 20}-04-08`, split: [{ name: 'World', share: 100, yearlyReturn: 0.08 }] };
  const own = sampleYear(year).map((edit) => (edit.kind === 'settings' ? { ...edit, fields: { ...edit.fields, autoInvest } } : edit)) as Edit[];
  await seed(server, [...own, once('Car', 400_000, `${year}-04`), once('Bike', 4_000, `${year}-04`), once('Tent', 6_000, `${year}-04`), once('Shoes', 3_000, `${year}-04`), correction(`${year}-05`, { set: 1_236_000_00 }), correction(`${year}-06`, { by: -14_000_00 })]);
  await page.goto(server.url);
  for (const width of [1280, 1000, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(column(page, 'January')).toBeVisible({ timeout: 15_000 });
    const places = new Map<string, string>();
    const measure = async (range: string) => {
      const top = async (one: Locator) => (await one.boundingBox())!.y;
      const from = await top(page.getByRole('heading', { level: 1 }));
      const parts = [
        page.getByRole('button', { name: /free money/ }).first(), page.getByText(/^(Added to|Taken from) free money$/), page.getByText('Correction', { exact: true }),
        page.getByText(/^One-time expenses (in|from) /), page.getByText('Add one-time expense'),
      ];
      const place = (await Promise.all(parts.map(top))).map((y) => Math.round(y - from)).join(' ');
      places.set(place, `${places.get(place) ?? ''} ${range}`);
    };
    for (const range of ['Last 12 months', 'Next 6 months', 'Next 12 months', 'Next 5 years', `All of ${year}`]) {
      await click(page, range);
      await measure(range);
    }
    for (const month of ['May', 'June', 'July']) {
      await column(page, month).click();
      await measure(month);
    }
    await click(page, 'Choose months');
    await measure('own months');
    await page.getByLabel('From', { exact: true }).selectOption(`${year}-07`);
    await page.getByLabel('To', { exact: true }).selectOption(`${year + 1}-12`);
    // January has the name of its year.
    await expect(page.getByText(width > 900 ? String(year + 1) : `’${String(year + 1).slice(2)}`, { exact: true }).first()).toBeVisible();
    // 18 months fit, and the page is never wider than the screen.
    if (width !== 1000) {
      const last = (await column(page, `December ${year + 1}`).boundingBox())!;
      expect(last.x + last.width).toBeLessThanOrEqual(width === 390 ? 390 - 16 : (await page.getByText('Where it goes', { exact: true }).boundingBox())!.x);
    }
    await measure('18 months');
    await column(page, `December ${year + 1}`).click();
    await measure('projected');
    expect([...places.values()]).toHaveLength(1);
    if (width === 390) await click(page, 'Back to the ranges');
    await click(page, `All of ${year}`);
  }
});

test('the one-time expenses of a month, the biggest first, against what is left', async ({ tab: page, server }) => {
  await seed(server, [...sampleYear(year), once('Tent', 6_000, `${year}-04`), once('Bike', 40_000, `${year}-04`), once('Shoes', 3_000, `${year}-04`)]);
  await page.goto(server.url);
  await column(page, 'January').click();
  await expect(page.getByText(`${kc('96 839')} is left this month.`)).toBeVisible();
  await expect(page.getByText('Nothing planned')).toBeVisible();
  await column(page, 'April').click();
  const lines = page.getByRole('button', { name: /^(New laptop|Tent|Bike|Shoes) / });
  await expect(lines).toHaveText([/^Bike/, /^New laptop/, /^Tent/]);
  await expect(page.getByText(`Takes ${plain('77 000')} of the ${kc('96 839')} left this month.`)).toBeVisible();
  await expect(page.getByRole('progressbar', { name: /^One-time expenses/ })).toHaveAttribute('aria-valuenow', '80');
  // The list starts under the title, and what is under it is on one line with "Add one-time expense".
  const add = (await page.getByRole('button', { name: 'Add one-time expense' }).boundingBox())!;
  const more = page.getByRole('button', { name: 'View 1 more in Expenses' });
  expect(Math.abs((await more.boundingBox())!.y - add.y)).toBeLessThan(2);
  await more.click();
  await expect(page.getByRole('heading', { name: 'Expenses', level: 1 })).toBeVisible();
});

test('without taxes it says so, and the limit is with the incomes', async ({ tab: page, server }) => {
  await open(page, server);
  await expect(page.getByText('Yearly income limit')).toHaveCount(0);
  await expect(page.getByText('No taxes are taken off your income.')).toHaveCount(0);
  await page.getByRole('link', { name: 'Incomes' }).click();
  await expect(page.getByText(`${kc('17 500')} left`)).toBeVisible();
  await expect(page.getByText(`with ${kc('131 500')} postponed`)).toBeVisible();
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
  await expect(title(page, 'March')).toBeVisible();
  await expect(page.getByText('Your free money runs out in March.')).toBeVisible();
  await expect(line(page, 'One-time expenses')).toContainText(kc('−300 000'));
  await expect(page.getByText('more than the')).toBeVisible();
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

test('a month is corrected, and later months count from it', async ({ tab: page, server }) => {
  await open(page, server);
  await column(page, 'April').click();
  await expect(line(page, 'Correction')).toContainText(kc('0'));
  await click(page, 'Set a correction in April');
  const window = form(page, 'Correction in April');
  const field = window.getByLabel('Free money at the end of April, in Kč');
  await expect(field).toHaveValue(plain('287 356'));
  await field.fill('a lot');
  await click(page, 'Save');
  await expect(window.getByText('Enter a number, such as')).toBeVisible();
  await field.fill('270 000');
  await expect(window.getByRole('status')).toHaveText(`${kc('270 000')} at the end of April, ${kc('17 356')} less than planned.`);
  await click(page, 'Save');
  await expect(window).toHaveCount(0);
  await expect(column(page, 'April')).toHaveAccessibleName(`April, free money ${kc('270 000')}`);
  await expect(line(page, 'Correction')).toContainText(kc('−17 356'));
  await expect(page.getByText(`You set it to ${kc('270 000')}`)).toBeVisible();
  await expect(column(page, 'May')).toHaveAccessibleName(`May, free money ${kc('338 339')}`);

  // A typed sign chooses − or +.
  await click(page, 'Edit the correction in April');
  await click(page, 'Spent more or less');
  await window.getByLabel('Compared with the plan for April, in Kč').fill('+1 500,50');
  await expect(window.getByLabel('Compared with the plan for April, in Kč')).toHaveValue('1 500,50');
  await expect(window.getByRole('button', { name: 'Plus, you spent less' })).toHaveAttribute('aria-pressed', 'true');
  await expect(window.getByRole('status')).toContainText(`${kc('1 500,50')} more than planned.`);
  await window.getByRole('button', { name: 'Minus, you spent more' }).click();
  await click(page, 'Save');
  await expect(page.getByText('You spent more than planned')).toBeVisible();
  await expect(line(page, 'Correction')).toContainText(kc('−1 500,50'));
  await page.reload();
  await column(page, 'April').click();
  await expect(line(page, 'Correction')).toContainText(kc('−1 500,50'));

  await click(page, 'Edit the correction in April');
  await click(page, 'Remove the correction in April');
  await expect(page.getByText('The correction in April was removed.')).toBeVisible();
  await expect(column(page, 'April')).toHaveAccessibleName(`April, free money ${kc('287 356')}`);
  await click(page, 'Undo');
  await expect(line(page, 'Correction')).toContainText(kc('−1 500,50'));
});

test('an earlier month that is set changes the ones before and after it', async ({ tab: page, server }) => {
  await seed(server, sampleYear(year));
  await page.goto(server.url);
  await click(page, 'Choose months');
  await page.getByLabel('From', { exact: true }).selectOption(`${year - 1}-09`);
  await column(page, `October ${year - 1}`).click();
  await click(page, `Set a correction in October ${year - 1}`);
  await fill(page, { [`Free money at the end of October ${year - 1}, in Kč`]: '50 000' });
  await click(page, 'Save');
  for (const [month, amount] of [['September', '50 000'], ['November', '50 000'], ['December', '0']]) {
    await expect(column(page, `${month} ${year - 1}`)).toHaveAccessibleName(`${month} ${year - 1}, free money ${kc(amount!)}`);
  }
  await column(page, `December ${year - 1}`).click();
  await expect(page.getByText('To what you had on 1 January')).toBeVisible();
  await expect(line(page, 'Correction')).toContainText(kc('−50 000'));
  await expect(column(page, 'January')).toHaveAccessibleName(`January, free money ${kc('96 839')}`);
});

test('the first start: what you have comes first, then income and expenses', async ({ tab: page, server }) => {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(server.url);
    await expect(page.getByRole('heading', { name: 'How much free money will you have?' })).toBeVisible();
    // In the middle, without scrolling.
    const steps = (await page.getByRole('list').boundingBox())!;
    expect(steps.y).toBeGreaterThan(250);
    expect(steps.y + steps.height).toBeLessThan(844);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  const step = (number: number) => page.getByRole('button', { name: new RegExp(`^${number}\\. `) });
  await expect(step(2)).toBeDisabled();
  await expect(step(3)).toBeDisabled();
  await step(1).click();
  await click(page, 'Save');
  await expect(page.getByText('Enter a number, such as')).toBeVisible();
  await form(page, 'What you have now').getByRole('textbox').fill('0');
  await click(page, 'Save');
  await expect(step(1)).toContainText(kc('0'));
  await expect(page.getByRole('button', { name: 'See the Overview' })).toHaveCount(0);

  await step(2).click();
  await addStream(page, 'Northwind');
  await addItem(page, { name: 'Base pay', amount: '95 000' });
  await page.getByRole('link', { name: 'Overview' }).click();
  await expect(step(2)).toContainText('Done');
  await click(page, 'See the Overview');
  await expect(page.getByText('Free money at the end of').first()).toBeVisible();
  // The next time it is there at once.
  await page.reload();
  await expect(page.getByText('Free money at the end of').first()).toBeVisible();
});

test('somebody who never said what they have is asked once', async ({ tab: page, server }) => {
  await seed(server, sampleYear(year).map((edit) => (edit.kind === 'settings' ? { ...edit, fields: { ...edit.fields, start: undefined } } : edit)) as Edit[]);
  await page.goto(server.url);
  await expect(page.getByRole('button', { name: /^2\. .*Done$/ })).toBeVisible();
  await page.getByRole('button', { name: /^1\. / }).click();
  await form(page, 'What you have now').getByRole('textbox').fill('50 000');
  await click(page, 'Save');
  await expect(page.getByText('Free money at the end of').first()).toBeVisible();
});

test('on a phone the months are changed with arrows, and everything fits', async ({ tab: page, server }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, server);
  await column(page, 'January').click();
  await expect(page.getByRole('button', { name: 'Nothing before' })).toBeDisabled();
  await page.getByRole('button', { name: 'February', exact: true }).click();
  await expect(title(page, 'February')).toBeVisible();
  // All twelve months fit without scrolling to the side.
  const box = (await column(page, 'December').boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(390 - 16);
  await expect(page.getByText('One-time expenses in Feb')).toBeVisible();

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
  await expect(title(page, 'December')).toBeVisible();
  await page.mouse.move(from.x + 5, from.y + 40, { steps: 8 });
  await page.mouse.up();
  await expect(title(page, 'February')).toBeVisible();

  await click(page, 'Add one-time expense');
  await expect(page.getByLabel('Month', { exact: true })).toHaveValue(`${year}-02`);
});

for (const { from, page: place, tile, full } of [
  { from: '/income', page: 'Overview', tile: 'Incomes', full: false },
  { from: '/income', page: 'Overview', tile: 'Expenses', full: true },
  { from: '/', page: 'Incomes', tile: 'Expenses', full: true },
  { from: '/', page: 'Expenses', tile: 'Incomes', full: true },
]) {
  test(`a click on the navigation counts when the data comes during it, at ${place}, ${full ? 'with' : 'without'} data`, async ({ tab: page, server }) => {
    if (full) await seed(server, sampleYear(year));
    await page.goto(`${server.url}${from}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('opening')).toHaveCount(0);
    let letThrough = () => {};
    const held = new Promise<void>((resolve) => (letThrough = resolve));
    // The browser reads what it shows from here.
    await page.route('**/api/v1/objects/**', async (route) => {
      await held;
      await route.continue();
    });
    await page.getByRole('link', { name: place }).click();
    await expect(page.getByText('Still opening your data…')).toBeVisible();
    await page.getByRole('link', { name: tile }).hover();
    await page.mouse.down();
    letThrough();
    await expect(page.getByText('Still opening your data…')).toHaveCount(0);
    await page.mouse.up();
    await expect(page.getByRole('heading', { level: 1, name: tile })).toBeVisible();
  });
}
