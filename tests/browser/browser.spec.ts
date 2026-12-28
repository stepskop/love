import { add, click, edit, expect, item, open, status, test } from './fixtures';

test('data is there after a reload', async ({ tab: page, server }) => {
  await open(page, server);
  await expect(page.getByText('No income yet.')).toBeVisible();
  await add(page, 'Office rental', '8 000,50');
  await expect(item(page)).toContainText('8\u00a0000,50\u00a0Kč');
  await expect(status(page)).toHaveText('Synced');
  await page.reload();
  await expect(item(page)).toContainText('Office rental');
});

test('opens and saves with no network, and sends the change later', async ({ tab: page, server }) => {
  await open(page, server);
  await add(page, 'Office rental', '8000');
  await expect(status(page)).toHaveText('Synced');

  await server.stop();
  await page.reload();
  await expect(item(page)).toContainText('Office rental');
  await edit(page, 'Amount, Kč', '9000');
  await expect(status(page)).toHaveText('Saved on this device. 1 change waiting to sync');
  await page.reload();
  await expect(item(page)).toContainText('9\u00a0000\u00a0Kč');
  await expect(status(page)).toHaveText('Saved on this device. 1 change waiting to sync');

  await server.start();
  await click(page, 'Sync now');
  await expect(status(page)).toHaveText('Synced');
});

test('two browsers edit offline: different fields, the same field, and a delete', async ({ newBrowser, server }) => {
  const [a, b] = await Promise.all([0, 1].map(async () => (await newBrowser()).newPage()));
  await open(a!, server);
  await open(b!, server);
  const sync = async () => {
    await server.start();
    for (const page of [a!, b!, a!]) {
      await click(page, 'Sync now');
      await expect(status(page)).toHaveText('Synced');
    }
  };
  await add(a!, 'Office rental', '8000');
  await expect(status(a!)).toHaveText('Synced');
  await click(b!, 'Sync now');
  await expect(item(b!)).toContainText('Office rental');

  await server.stop();
  await edit(a!, 'Name', 'Desk rental');
  await edit(b!, 'Amount, Kč', '9000');
  await sync();
  for (const page of [a!, b!]) {
    await expect(item(page)).toContainText('Desk rental');
    await expect(item(page)).toContainText('9\u00a0000\u00a0Kč');
  }

  await server.stop();
  await edit(a!, 'Amount, Kč', '1');
  await edit(b!, 'Amount, Kč', '2');
  await sync();
  for (const page of [a!, b!]) {
    await expect(item(page)).toContainText('2\u00a0Kč');
    await click(page, 'Show earlier values');
    await expect(item(page)).toContainText('Earlier amounts: 1\u00a0Kč');
  }

  await server.stop();
  await click(a!, 'Delete');
  await edit(b!, 'Name', 'Kept?');
  await sync();
  for (const page of [a!, b!]) {
    await expect(item(page)).toHaveCount(0);
    await expect(page.getByTestId('deleted-item')).toContainText('Kept? (deleted)');
  }
});

test('two tabs share the data, and the second takes over when the first closes', async ({ newBrowser, server }) => {
  const context = await newBrowser();
  const first = await context.newPage();
  await open(first, server);
  const second = await context.newPage();
  await open(second, server);

  await add(second, 'From the second tab', '1');
  await expect(item(first)).toContainText('From the second tab');
  await add(first, 'From the first tab', '2');
  await expect(item(second)).toHaveCount(2);

  // Longer than a tab keeps trying to open the files, so only the lock can hand them over.
  await second.waitForTimeout(6_000);
  await first.close();
  await add(second, 'After the first closed', '3');
  await expect(item(second)).toHaveCount(3);
  await second.reload();
  await expect(item(second)).toHaveCount(3);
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
  for (const tab of tabs) await expect(item(tab)).toHaveCount(15);
  await tabs[0]!.close();
  await expect(status(tabs[1]!)).toHaveText('Synced');
  await tabs[1]!.reload();
  await expect(item(tabs[1]!)).toHaveCount(15);
});
