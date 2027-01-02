import { SETTINGS_ID } from '@love/core';
import type { Page } from '@playwright/test';

import { TRADING_212_KEYS } from '../trading212';
import { asDevice } from './desktop';
import { answer, click, expect, fill, form, row, sampleYear, seed, test } from './fixtures';

const euro = (text: string) => `€${text.replaceAll(' ', '\u00a0')}`;
const connectWith = async (page: Page, secret = TRADING_212_KEYS.secret) => {
  await fill(page, { 'API key': TRADING_212_KEYS.key, 'API secret': secret });
  await click(page, 'Connect');
};

test('connects Trading 212, shows the portfolio, refreshes and disconnects', async ({ tab: page, server }) => {
  await page.goto(`${server.url}/investments`);
  await click(page, 'Connect Trading 212');
  const window = form(page, 'Trading 212');
  await click(page, 'Connect');
  await expect(window.getByText('Paste the key from Trading 212.')).toBeVisible();
  await connectWith(page, 'wrong');
  await expect(window.getByRole('alert')).toContainText('Trading 212 doesn’t accept this key');
  await connectWith(page);
  await expect(window).toBeHidden();

  await expect(page.getByText(euro('10 000')).first()).toBeVisible();
  await expect(page.getByText(`+${euro('1 000')} (11.1%)`)).toBeVisible();
  const table = page.getByRole('table', { name: 'Distribution' });
  await expect(table.getByRole('row')).toHaveCount(6);
  await expect(table.getByRole('row', { name: /Europe shares/ })).toContainText(`−${euro('100')} (−4.8%)`);
  await expect(page.getByRole('img', { name: /World shares 61.5%.*Others 7.7%/ })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /Investments/ })).toContainText('245\u00a0000\u00a0Kč');
  await expect(page.getByText(/^5 requests in \w+, 4 in the last refresh$/)).toBeVisible();

  await server.query('UPDATE connections SET refreshed_at = refreshed_at - 60000');
  server.trading212.total = 12_000;
  await click(page, 'Refresh');
  await expect(page.getByText(`+${euro('3 000')} (33.3%)`)).toBeVisible();
  await server.query('UPDATE connections SET refreshed_at = refreshed_at - 60000');
  server.trading212.broken = 503;
  await click(page, 'Refresh');
  await expect(page.getByRole('alert')).toHaveText('Trading 212 doesn’t work now. Try again later.');
  await expect(page.getByText(`+${euro('3 000')} (33.3%)`)).toBeVisible();

  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByText('EUR account', { exact: true })).toBeVisible();
  await expect(page.getByText('Your server keeps the access keys and does the refreshing.')).toBeVisible();
  await click(page, 'Disconnect Trading 212');
  await page.getByRole('dialog', { name: 'Disconnect Trading 212?' }).getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.getByText('Not connected')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).not.toContainText('245');
});

test('what is not set up is in two cards, beside each other only on a wide screen', async ({ tab: page, server }) => {
  const boxes = async () => {
    const [plan, connect] = await Promise.all(['Set up invest plan', 'Connect Trading 212'].map((name) => page.getByRole('button', { name }).boundingBox()));
    return { plan: plan!, connect: connect! };
  };
  await page.goto(`${server.url}/investments`);
  await expect(page.getByRole('button', { name: 'Connect Trading 212' })).toBeVisible({ timeout: 15_000 });
  const wide = await boxes();
  expect(wide.plan.y).toBeCloseTo(wide.connect.y, 0);
  expect(wide.plan.width).toBeCloseTo(wide.connect.width, 0);
  expect(wide.connect.x).toBeGreaterThan(wide.plan.x + wide.plan.width);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(async () => {
    const phone = await boxes();
    expect(phone.connect.y).toBeGreaterThan(phone.plan.y + phone.plan.height);
    expect(phone.plan.x).toBeCloseTo(phone.connect.x, 0);
    expect(phone.plan.width).toBeCloseTo(phone.connect.width, 0);
    expect(phone.plan.width).toBeGreaterThan(300);
  }).toPass({ timeout: 5_000 });
});

test('Investments refreshes by itself when the last update is over 5 minutes old', async ({ tab: page, server }) => {
  const older = (minutes: number) => server.query(`UPDATE connections SET refreshed_at = refreshed_at - ${minutes * 60_000}`);
  const gain = (text: string) => expect(page.getByText(new RegExp(`^\\+€${text}`)).first()).toBeVisible();
  const failed = page.getByText('Trading 212 doesn’t work now. Try again later.');
  // Stops shortly before a refresh, because a jump over its requests would end them as too slow.
  const almost = (minutes: number) => page.clock.runFor(minutes * 60_000 - 2_000);
  await page.clock.install();
  await page.goto(`${server.url}/investments`);
  await click(page, 'Connect Trading 212');
  await connectWith(page);
  await gain('1\\s000');

  // Not before 5 minutes, also when it is opened again.
  await older(4);
  server.trading212.total = 12_000;
  await page.reload();
  await expect(page.getByRole('button', { name: 'Refresh' })).toBeEnabled();
  await page.clock.runFor(30_000);
  await gain('1\\s000');
  await page.clock.runFor(28_000);
  await gain('3\\s000');

  // Only while it is on the screen.
  await older(6);
  server.trading212.total = 13_000;
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.clock.runFor(6 * 60_000);
  const [saved] = await server.query('SELECT refreshed_at FROM connections');
  expect(Number(saved!.refreshed_at)).toBeLessThan(Date.now() - 5 * 60_000);
  await page.getByRole('link', { name: /Investments/ }).first().click();
  await gain('4\\s000');

  // One that fails isn't tried again and again.
  await older(6);
  server.trading212.broken = 503;
  await almost(5);
  await expect(failed).toBeVisible();
  server.trading212.broken = undefined;
  server.trading212.total = 14_000;
  await almost(4);
  await gain('4\\s000');
  await page.clock.runFor(58_000);
  await gain('5\\s000');
  await expect(failed).toBeHidden();
});

test('the invest plan is typed in, and shows where it could lead', async ({ tab: page, server, newBrowser }) => {
  await page.goto(`${server.url}/investments`);
  await click(page, 'Connect Trading 212');
  await connectWith(page);
  await click(page, 'Set up invest plan');
  const window = form(page, 'Invest plan');
  await expect(window.getByText('World shares', { exact: true })).toBeVisible();
  await fill(page, { 'Every month, €': '200', 'Day of the month': '5', 'Goal, €': '100 000', 'Goal date': '2050-04-08' });
  await fill(page, { 'Split of World shares, %': '70', '5-year return of World shares, %': '9', 'Split of Europe shares, %': '20', '5-year return of Europe shares, %': '6' });
  await click(page, 'Save');
  await expect(window.getByText('90% in total, should be 100%')).toBeVisible();
  await click(page, 'Remove Gold');
  await fill(page, { 'Split of World shares, %': '80' });
  await expect(window.getByText('8.4%')).toBeVisible();
  await click(page, 'Save');
  await expect(window).toBeHidden();

  await expect(page.getByText('8 April 2050')).toBeVisible();
  await expect(page.getByText('On track')).toBeVisible();
  await expect(page.getByRole('img', { name: /^Grows to €\d+\s000 by April 2050\. The goal is €100\s000\.$/ })).toBeVisible();
  await expect(page.getByText('Past returns don’t predict future ones.')).toBeVisible();

  // It is synced like everything that a person types in.
  const other = await (await newBrowser()).newPage();
  await other.goto(`${server.url}/investments`);
  await expect(other.getByText('8 April 2050')).toBeVisible();
  await click(page, 'Edit invest plan');
  await fill(page, { 'Goal, €': '900 000' });
  await click(page, 'Save');
  await expect(page.getByText(/^Behind by €\d+\s000$/)).toBeVisible();
});

test('an invest plan works without Trading 212, and starts from the portfolio once it is connected', async ({ tab: page, server }) => {
  const year = new Date().getFullYear() + 1;
  await seed(server, sampleYear(year));
  await page.goto(`${server.url}/investments`);
  await expect(page.getByRole('button', { name: 'Connect Trading 212' })).toBeVisible();
  await click(page, 'Set up invest plan');
  const window = form(page, 'Invest plan');
  await fill(page, { 'Every month, Kč': '2 000', 'Day of the month': '5', 'Already invested, Kč': '50 000', 'Goal, Kč': '1 000 000', 'Goal date': '2050-04-08' });
  await click(page, 'Add instrument');
  await expect(window.getByText('In your portfolio')).toHaveCount(0);
  const search = page.getByRole('group', { name: 'Add instrument' }).getByRole('textbox');
  await search.fill('tech');
  await search.press('Enter');
  await click(page, 'Add Tech Shares UCITS ETF EUR (Acc), TECH, XETRA');
  await fill(page, { 'Split of Tech Shares, %': '100' });
  await expect(window.getByText('TECH, calculated')).toBeVisible();
  await click(page, 'Save');
  await expect(window).toBeHidden();
  await expect(page.getByText('Already invested')).toBeVisible();
  await expect(page.getByText('50\u00a0000\u00a0Kč', { exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Grows to .* by April 2050/ })).toBeVisible();
  await expect(page.getByText(/^Calculated from Yahoo Finance prices to the end of \w+ \d{4}, in CZK/)).toBeVisible();

  await page.getByRole('link', { name: /Overview/ }).first().click();
  await page.getByRole('button', { name: /^January.*free money/ }).first().click();
  await expect(page.getByText('Sent to your investments').locator('../..')).toContainText('−2\u00a0000\u00a0Kč');
  await expect(page.getByText('Total invested')).toBeVisible();
  await page.getByRole('link', { name: /Investments/ }).first().click();
  await expect(page).toHaveURL(/\/investments$/); // Or the Overview would be loaded again.

  // A month later, opening the page asks for new returns by itself. Refresh is only there when that fails.
  await server.query(`UPDATE instrument_returns SET saved = replace(saved::text, '"asked":"20', '"asked":"19')::json`);
  server.trading212.yahooWorks = false;
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Yahoo Finance didn’t answer');
  server.trading212.yahooWorks = true;
  await click(page, 'Refresh');
  await expect(page.getByText(/^Calculated from Yahoo Finance prices/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refresh' })).toHaveCount(0);

  // The plan stays, and starts from the portfolio of 10 000 € at 24.50.
  await click(page, 'Connect Trading 212');
  await connectWith(page);
  await expect(page.getByText('Distribution')).toBeVisible();
  await expect(page.getByText('Already invested')).toHaveCount(0);
  await expect(page.getByRole('img', { name: /^Grows to .* by April 2050/ })).toBeVisible();
  await click(page, 'Edit invest plan');
  await expect(page.getByLabel('Every month, Kč')).toBeVisible();
  await expect(page.getByLabel('Already invested, Kč')).toHaveCount(0);
});

test('returns are calculated, and can be typed instead', async ({ tab: page, server }) => {
  await page.goto(`${server.url}/investments`);
  await click(page, 'Connect Trading 212');
  await connectWith(page);
  await click(page, 'Set up invest plan');
  const window = form(page, 'Invest plan');
  await expect(window.getByText('WRLD, calculated')).toBeVisible();
  await expect(page.getByLabel('5-year return of World shares, %')).toHaveValue('10');
  await click(page, 'Remove Gold');
  await fill(page, { 'Every month, €': '200', 'Day of the month': '5', 'Goal, €': '100 000', 'Goal date': '2050-04-08', 'Split of World shares, %': '50', 'Split of Europe shares, %': '20' });

  // Typing another return, and going back.
  await fill(page, { '5-year return of Europe shares, %': '5' });
  await expect(window.getByText('EURP, typed by you')).toBeVisible();
  await click(page, 'Use 6% for Europe shares');
  await expect(window.getByText('EURP, calculated')).toBeVisible();
  await fill(page, { '5-year return of Europe shares, %': '4' });

  await click(page, 'Add instrument');
  await expect(window.getByText('In your portfolio')).toBeVisible();
  await expect(window.getByRole('button', { name: 'Add Gold, GOLD' })).toBeVisible();
  const search = page.getByRole('group', { name: 'Add instrument' }).getByRole('textbox');
  await search.fill('nothing like this');
  await search.press('Enter');
  await expect(window.getByText(/^Nothing found/)).toBeVisible();
  await search.fill('tech');
  await click(page, 'Search');
  await click(page, 'Add Young Tech UCITS ETF, YONG, Milan');
  await expect(window.getByText(/^YONG, prices only since \w+ \d{4}\. Type a return\.$/)).toBeVisible();
  await click(page, 'Save');
  await expect(window.getByText('Such as 8.5')).toBeVisible();
  await click(page, 'Remove Young Tech');
  await click(page, 'Add instrument');
  await search.fill('tech');
  await click(page, 'Search');
  await click(page, 'Add Tech Shares UCITS ETF EUR (Acc), TECH, XETRA');
  await expect(page.getByLabel('5-year return of Tech Shares, %')).toHaveValue('15');
  await expect(page.getByLabel('Split of Tech Shares, %')).toHaveValue('30');
  await expect(window.getByText('10.3%')).toBeVisible();
  await click(page, 'Save');
  await expect(window).toBeHidden();

  const split = page.getByRole('table', { name: 'Split' });
  await expect(split.getByRole('row', { name: /World shares/ })).toContainText('10.0%');
  await expect(split.getByRole('row', { name: /World shares/ })).not.toContainText('Typed by you');
  await expect(split.getByRole('row', { name: /Europe shares/ })).toContainText('Typed by you');
  await expect(page.getByText(/^Calculated from Yahoo Finance prices to the end of \w+ \d{4}, in EUR and with dividends\./)).toBeVisible();

  // A month later, a refresh gets new ones for those that weren't typed.
  await server.query(`UPDATE instrument_returns SET saved = replace(saved::text, '"asked":"20', '"asked":"19')::json`);
  server.trading212.yahooWorks = false;
  server.trading212.askedYahoo = [];
  await click(page, 'Refresh');
  await expect(page.getByRole('alert')).toContainText('Yahoo Finance didn’t answer, so some returns only go to the end of');
  server.trading212.yahooWorks = true;
  await click(page, 'Refresh');
  await expect(page.getByText(/^Calculated from Yahoo Finance prices/)).toBeVisible();
  expect(server.trading212.askedYahoo.sort()).toEqual(['TECH.DE', 'TECH.DE', 'WRLD.DE', 'WRLD.DE']);
});

test('the Overview takes investing off free money, and shows the portfolio in Kč', async ({ tab: page, server }) => {
  const year = new Date().getFullYear() + 1;
  await seed(server, [
    ...sampleYear(year),
    { kind: 'settings', id: SETTINGS_ID, fields: { autoInvest: { currency: 'EUR', monthly: 200_00, day: 5, goal: 100_000_00, until: `${year + 20}-04-08`, split: [{ name: 'World shares', share: 100, yearlyReturn: 0.08 }] } } },
  ]);
  await page.goto(server.url);
  await expect(page.getByText('€200 of investing every month isn’t counted')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('link', { name: /Investments/ }).click();
  await click(page, 'Connect Trading 212');
  await connectWith(page);
  await page.getByRole('link', { name: /Overview/ }).click();
  await page.getByRole('button', { name: /^January.*free money/ }).first().click();
  // 200 € at 24.50.
  await expect(page.getByText('Sent to your investments').locator('../..')).toContainText('−4\u00a0900\u00a0Kč');
  await expect(page.getByText(/^After taxes, expenses and investing/)).toBeVisible();
  await expect(page.getByText('isn’t counted')).toHaveCount(0);
  await expect(page.getByText('Total invested')).toBeVisible();
  await expect(page.getByText('+24\u00a0500\u00a0Kč (11.1%) total return')).toBeVisible();
  await expect(page.getByText(`${euro('10 000')} at 24.50 Kč per EUR. €200 invested every month.`)).toBeVisible();
  await click(page, 'View investments');
  await expect(page.getByRole('heading', { name: 'Investments', level: 1 })).toBeVisible();
});

test('overrides pause the invest plan or change its amount, also on the Overview', async ({ tab: page, server }) => {
  const year = new Date().getFullYear() + 1;
  await seed(server, [
    ...sampleYear(year),
    { kind: 'settings', id: SETTINGS_ID, fields: { autoInvest: { currency: 'EUR', monthly: 200_00, day: 5, from: `${year}-02`, goal: 100_000_00, until: `${year + 20}-04-08`, split: [{ name: 'World shares', share: 100, yearlyReturn: 0.08 }] } } },
  ]);
  await page.goto(`${server.url}/investments`);
  await click(page, 'Connect Trading 212');
  await connectWith(page);
  await expect(page.getByText(`February ${year}`)).toBeVisible();
  const window = form(page, 'New override');
  const add = async (from: string, to: string) => {
    await click(page, 'Add override');
    await page.getByLabel('From', { exact: true }).selectOption(from);
    await page.getByLabel('To', { exact: true }).selectOption(to);
  };
  await add(`May ${year}`, `July ${year}`);
  await expect(window.getByText('Payments left out').locator('..')).toContainText('3');
  await expect(window.getByText(`${euro('600')} more`)).toBeVisible();
  await click(page, 'Save');
  await expect(window).toBeHidden();
  await expect(row(page, `May to July ${year}`)).toContainText('Paused');
  await expect(page.getByText('To reach the goal, invest in months without an override')).toBeVisible();

  await add(`May ${year}`, 'No end');
  await expect(window.getByText('Another override starts in this month too.')).toBeVisible();
  await page.getByLabel('From', { exact: true }).selectOption(`July ${year}`);
  await click(page, 'Another amount');
  await click(page, 'Save');
  await expect(window.getByText('Enter an amount, such as 200')).toBeVisible();
  await fill(page, { 'Every month, €': '500' });
  await expect(window.getByText(`This overlaps with “May to July ${year}”.`)).toBeVisible();
  await click(page, 'Save');
  await expect(row(page, `From July ${year}, no end`)).toContainText(`${euro('300')} more than usual`);

  await page.getByRole('link', { name: /Overview/ }).click();
  await click(page, 'Choose months'); // The next 12 months have only some of them, and in some years none.
  await page.getByLabel('From', { exact: true }).selectOption(`Jan ${year}`);
  await page.getByLabel('To', { exact: true }).selectOption(`Dec ${year}`);
  const investing = page.getByText('Investing', { exact: true }).locator('../..');
  const pick = (month: string) => page.getByRole('button', { name: new RegExp(`^${month}.*free money`) }).first().click();
  await pick('January');
  await expect(investing).toContainText(`Starts in February ${year}`);
  await pick('June');
  await expect(investing).toContainText('Paused by an override');
  await pick('July');
  // 500 € at 24.50.
  await expect(investing).toContainText('−12\u00a0250\u00a0Kč');
  await expect(investing).toContainText(`${euro('500')} instead of ${euro('200')}`);
  await click(page, 'Edit override');

  // Editing the plan keeps the overrides, and removing one can be undone.
  await click(page, 'Edit invest plan');
  await fill(page, { 'Every month, €': '300' });
  await click(page, 'Save');
  await expect(row(page, `From July ${year}, no end`)).toContainText(`${euro('200')} more than usual`);
  await row(page, `May to July ${year}`).click();
  await click(page, `Remove May to July ${year}`);
  await expect(page.getByText(`May to July ${year} was removed.`)).toBeVisible();
  await expect(row(page, `May to July ${year}`)).toHaveCount(0);
  await click(page, 'Undo');
  await expect(row(page, `May to July ${year}`)).toBeVisible();
});

test('a key that isn’t sent yet is not lost by accident', async ({ tab: page, server }) => {
  await page.goto(`${server.url}/settings`);
  await click(page, 'Connect Trading 212');
  await fill(page, { 'API key': TRADING_212_KEYS.key });
  await click(page, 'Close');
  await answer(page, 'Keep editing');
  await expect(page.getByLabel('API key')).toHaveValue(TRADING_212_KEYS.key);
});

test('a computer without a server says that it needs one', async ({ tab: page, server }) => {
  await asDevice(page);
  await page.goto(server.url);
  await page.getByRole('button', { name: /^Only on this device/ }).click();
  await page.getByRole('link', { name: /Investments/ }).click();
  await expect(page.getByText('Connect Love to your server first.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Connect Trading 212' })).toHaveCount(0);
});
