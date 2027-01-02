import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from '@playwright/test';
mkdirSync('shots', { recursive: true });
const exe = 'apps/desktop/src-tauri/target/debug/love.exe';
const screen = (name) => spawnSync('pwsh', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object Drawing.Bitmap $b.Width,$b.Height; [Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size); $i.Save("$pwd/shots/${name}.png")`]);
async function start() {
  const child = spawn(exe, { env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9222' }, stdio: 'inherit' });
  child.on('exit', (code) => console.log('the app ended', code));
  let browser, page;
  for (let i = 0; i < 60 && !page; i++) {
    await wait(1000);
    browser ??= await chromium.connectOverCDP('http://127.0.0.1:9222').catch(() => undefined);
    page = browser?.contexts().flatMap((c) => c.pages())[0];
    if (i % 5 === 4 && !page) { await browser?.close().catch(() => {}); browser = undefined; }
  }
  if (!page) { screen('no-page'); console.log('no page', await fetch('http://127.0.0.1:9222/json').then((r) => r.text(), String)); process.exit(1); }
  page.setDefaultTimeout(15000);
  await page.waitForFunction(() => window.loveDesktop && document.querySelector('h1,[role=heading]'));
  return { child, page };
}
let { child, page } = await start();
console.log('ways', JSON.stringify(await page.evaluate(() => window.loveDesktop.owner.look().catch(String))));
console.log('ask', JSON.stringify(await page.evaluate(() => Promise.race([window.loveDesktop.owner.ask('Unlock Love', false).catch(String), new Promise((r) => setTimeout(r, 8000, 'a window is open'))]))));
screen('asked');
await page.getByRole('button', { name: /^Only on this device/ }).click();
await page.getByText('Lock Love?').waitFor(); await wait(500); screen('setup');
await page.getByRole('button', { name: 'Choose a PIN' }).click();
for (const t of ['Choose a PIN', 'Type it again']) { await page.getByRole('heading', { name: t }).waitFor(); await page.keyboard.type('1234'); }
await page.getByRole('link', { name: 'Settings' }).click(); await wait(1000); screen('settings');
child.kill(); await wait(2500);
({ child, page } = await start());
await page.getByText('Enter your PIN').waitFor(); await page.keyboard.type('1299'); await page.getByText('Wrong PIN, 4 tries left').waitFor(); await page.keyboard.type('12'); await wait(300); screen('pin');
await page.keyboard.type('34'); await page.getByRole('link', { name: 'Settings' }).waitFor(); await wait(800); screen('unlocked'); console.log('unlocked with the PIN after starting again');
child.kill(); process.exit(0);
