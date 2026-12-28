import { add, click, edit, expect, item, open, status, test } from './fixtures';

test('data is there after a reload', async ({ tab: page, server }) => {
  await open(page, server);
  await expect(page.getByText('No income yet.')).toBeVisible();
  await add(page, 'Office rental', '8 000,50');
  await expect(item(page)).toContainText('8\u00a0000,50\u00a0Kč');
  await expect(status(page)).toHaveText('Everything is saved');
  await edit(page, 'Amount, Kč', '9000');
  await click(page, 'Show earlier values');
  await expect(item(page)).toContainText('Earlier amounts: 8\u00a0000,50\u00a0Kč');
  await page.reload();
  await expect(item(page)).toContainText('9\u00a0000\u00a0Kč');

  await click(page, 'Delete');
  await expect(page.getByTestId('deleted-item')).toContainText('Office rental (deleted)');
  await click(page, 'Restore');
  await expect(item(page)).toContainText('Office rental');
});

test('without a connection nothing is lost: the form stays, and saving works once the server is back', async ({ tab: page, server }) => {
  await open(page, server);
  await add(page, 'Office rental', '8000');

  await server.stop();
  await click(page, 'Add income');
  await page.getByLabel('Name').fill('Bonus');
  await page.getByLabel('Amount, Kč').fill('500');
  await click(page, 'Save');
  await expect(page.getByRole('alert')).toContainText('This was not saved. There is no connection to the server.');
  await expect(status(page)).toHaveText('There is no connection to the server. Changes can’t be saved until it is back.');
  await expect(item(page)).toContainText('Office rental'); // What was on the screen stays.
  await expect(page.getByLabel('Name')).toHaveValue('Bonus');

  await server.start();
  await click(page, 'Save');
  await expect(item(page)).toHaveCount(2);
  await expect(status(page)).toHaveText('Everything is saved');
});

test('says when a delete was not saved', async ({ tab: page, server }) => {
  await open(page, server);
  await add(page, 'Office rental', '8000');
  await server.stop();
  await click(page, 'Delete');
  await expect(page.getByRole('alert')).toContainText('This was not saved.');
  await expect(item(page)).toContainText('Office rental');
});

test('opens by itself when the server comes back', async ({ tab: page, server }) => {
  // The page itself comes from the server, so only its data can be missing.
  let broken = true;
  await page.route('**/api/**', (route) => (broken ? route.abort() : route.continue()));
  await page.goto(server.url);
  await expect(page.getByRole('status')).toContainText('There is no connection to the server.');
  broken = false;
  await expect(page.getByRole('heading', { name: 'Income' })).toBeVisible({ timeout: 15_000 });
});

test('another browser gets the changes', async ({ newBrowser, server }) => {
  const [a, b] = await Promise.all([0, 1].map(async () => (await newBrowser()).newPage()));
  await open(a!, server);
  await open(b!, server);
  await add(a!, 'Office rental', '8000');
  await expect(item(b!)).toContainText('Office rental', { timeout: 15_000 }); // It looks every 10 seconds.
  await edit(b!, 'Name', 'Desk rental');
  await click(a!, 'Sync now');
  await expect(item(a!)).toContainText('Desk rental');
});

test('many saves from three tabs at once are all kept', async ({ newBrowser, server }) => {
  const context = await newBrowser();
  const tabs = [await context.newPage(), await context.newPage(), await context.newPage()];
  for (const tab of tabs) await open(tab, server);
  await Promise.all(
    tabs.map(async (tab, t) => {
      for (let i = 0; i < 5; i++) await add(tab, `Tab ${t}, item ${i}`, `${i}`);
    }),
  );
  for (const tab of tabs) {
    await click(tab, 'Sync now');
    await expect(item(tab)).toHaveCount(15);
  }
});
