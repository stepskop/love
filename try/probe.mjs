import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from '@playwright/test';
mkdirSync('shots', { recursive: true });
const exe = ['debug', 'release'].map((kind) => `apps/desktop/src-tauri/target/${kind}/love.exe`).find(existsSync);
const child = spawn(exe, { env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9222' }, stdio: 'inherit' });
let ended; child.on('exit', (code) => { ended = code; console.log('the app ended', code); });
const ps = (name, ...args) => { const r = spawnSync('pwsh', ['-NoProfile', '-File', 'try/hit.ps1', '-Do', name, ...args.map(String)], { encoding: 'utf8' }); return (r.stdout + r.stderr).trim(); };
const say = (...a) => console.log(...a);
let browser;
for (let i = 0; i < 30 && !browser; i++) { await wait(1000); browser = await chromium.connectOverCDP('http://127.0.0.1:9222').catch(() => {}); }
if (!browser) {
  say('not reachable, ended:', ended, ps('state', '-Out', 'unreachable'));
  say(spawnSync('pwsh', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -match 'love|webview' } | Select-Object -Property ProcessId, CommandLine | Format-List | Out-String -Width 2000; netstat -ano | findstr 9222"], { encoding: 'utf8' }).stdout);
  process.exit(1);
}
let page;
for (let i = 0; i < 40 && !page; i++) {
  page = browser.contexts().flatMap((c) => c.pages())[0];
  if (!page) { await wait(1000); if (i % 5 === 4) { await browser.close().catch(() => {}); browser = await chromium.connectOverCDP('http://127.0.0.1:9222'); } }
}
if (!page) { say('no page', await (await fetch('http://127.0.0.1:9222/json')).text(), ps('state', '-Out', 'no-page')); process.exit(1); }
page.setDefaultTimeout(15000);
say(await page.evaluate(() => ({ ua: navigator.userAgent, url: location.href, dpr: devicePixelRatio, size: [innerWidth, innerHeight], supports: Object.fromEntries(['drag', 'no-drag', 'maximize', 'minimize', 'close', 'maximize-button', 'caption', 'top-left-corner'].map((v) => [v, CSS.supports('app-region', v)])) })));
ps('restore'); say('start', ps('state', '-Out', 'start'));
await page.getByRole('button', { name: /^Only on this device/ }).click();
await page.getByTestId('top-nav').waitFor(); await wait(1000);
const middle = async (role, name) => { const b = await page.getByRole(role, { name, exact: true }).filter({ visible: true }).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2].map(Math.round); };
const at = (p) => ['-X', p[0], '-Y', p[1]];
const spots = { empty: [600, 24], logo: [30, 24], minimize: await middle('button', 'Minimize'), maximize: await middle('button', 'Maximize'), close: await middle('button', 'Close window'), settings: await middle('link', 'Settings'), taxes: await middle('link', 'Taxes'), corner: [(await page.evaluate(() => innerWidth)) - 1, 1], top: [600, 1] };
for (const [name, p] of Object.entries(spots)) say('hit', name, p.join(), ps('hit', ...at(p)));
const regions = (on) => page.evaluate((on) => { for (const [name, region] of [['Minimize', 'minimize'], ['Maximize', 'maximize'], ['Close window', 'close']]) document.querySelector(`[aria-label="${name}"]`).style.setProperty('app-region', on ? region : 'no-drag'); return [...document.querySelectorAll('[aria-label]')].filter((e) => /Minimize|Maximize|Close w/.test(e.ariaLabel)).map((e) => getComputedStyle(e).getPropertyValue('app-region')); }, on);
say('with regions', await regions(true)); await wait(500);
for (const name of ['minimize', 'maximize', 'close']) say('region hit', name, ps('hit', ...at(spots[name])));
ps('move', ...at(spots.maximize), '-Out', 'region-hover-maximize'); say('hovered', await page.evaluate(() => document.querySelector('[aria-label="Maximize"]').matches(':hover')));
ps('click', ...at(spots.maximize)); say('region click', ps('state')); ps('restore');
await regions(false); await wait(500);
ps('move', ...at(spots.maximize), '-Out', 'hover-maximize');
ps('move', ...at(spots.close), '-Out', 'hover-close');
ps('drag', ...at(spots.empty), '-X2', 60, '-Y2', 40); say('dragged', ps('state'));
ps('double', ...at(spots.empty)); say('double', ps('state', '-Out', 'maximized'), await page.getByRole('button', { name: 'Restore', exact: true }).count());
const back = await middle('button', /Restore|Maximize/); ps('click', ...at(await middle('button', 'Restore').catch(() => back))); say('restored', ps('state'));
ps('click', ...at(await middle('button', 'Maximize'))); say('maximize click', ps('state')); 
ps('click', ...at(await middle('button', 'Restore'))); say('restore click', ps('state'));
ps('right', ...at(spots.empty), '-Out', 'menu'); await page.keyboard.press('Escape'); ps('click', '-X', 600, '-Y', 500);
ps('click', ...at(await middle('link', 'Settings'))); say('settings', page.url(), ps('state', '-Out', 'settings'));
ps('click', ...at(await middle('button', 'Minimize'))); say('minimized', ps('state')); ps('restore'); await wait(500); say('back', ps('state'));
ps('click', ...at(await middle('button', 'Close window'))); await wait(1500); say('closed', ps('state'));
process.exit(0);
