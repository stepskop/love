// Real touch sequences through WebDriverAgent, much faster one after another than Maestro's. After each: does a tap still open a form?
import { execSync } from 'node:child_process';
import { createServer } from 'node:http';
import { appendFileSync } from 'node:fs';
createServer((request, response) => {
  request.on('data', (data) => appendFileSync('/tmp/love.log', data)).on('end', () => { appendFileSync('/tmp/love.log', '\n'); response.end('ok'); });
}).listen(9999);
const A = 'xyz.stepskop.love', BASE = 'http://127.0.0.1:8100';
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const call = async (path: string, body?: unknown, method = body ? 'POST' : 'GET') => {
  const answer = (await (await fetch(BASE + path, { method, body: body ? JSON.stringify(body) : undefined, headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(60_000) })).json()) as { value: any };
  if (answer.value?.error) throw new Error(`${path}: ${answer.value.message}`);
  return answer.value;
};
let S = '';
const start = async () => {
  S = `/session/${(await call('/session', { capabilities: { alwaysMatch: { bundleId: A, forceAppLaunch: true, shouldWaitForQuiescence: false, waitForIdleTimeout: 0 } } })).sessionId}`;
  await call(`${S}/appium/settings`, { settings: { waitForIdleTimeout: 0, animationCoolOffTimeout: 0, snapshotMaxDepth: 80 } });
};
type Step = ['down' | 'move', number, number, number] | ['up'] | ['wait', number];
const actions = (steps: Step[], id = 'f1') => ({
  type: 'pointer', id, parameters: { pointerType: 'touch' },
  actions: steps.flatMap((step): object[] =>
    step[0] === 'down' ? [{ type: 'pointerMove', duration: step[3], x: step[1], y: step[2] }, { type: 'pointerDown', button: 0 }]
    : step[0] === 'move' ? [{ type: 'pointerMove', duration: step[3], x: step[1], y: step[2] }]
    : step[0] === 'wait' ? [{ type: 'pause', duration: step[1] }] : [{ type: 'pointerUp', button: 0 }]),
});
const touch = (...steps: Step[]) => call(`${S}/actions`, { actions: [actions(steps)] });
const flick = (up = true): Step[] => (up ? [['down', 200, 650, 0], ['move', 200, 350, 90], ['up']] : [['down', 200, 350, 0], ['move', 200, 650, 90], ['up']]);
const tapAt = (x: number, y: number): Step[] => [['down', x, y, 0], ['wait', 50], ['up']];

const find = async (predicate: string) => {
  const found: Record<string, string>[] = await call(`${S}/elements`, { using: 'predicate string', value: predicate });
  return Promise.all(found.map(async (one) => call(`${S}/element/${Object.values(one)[0]}/rect`).catch(() => undefined)));
};
const has = async (label: string, ms = 2500) => {
  for (const end = Date.now() + ms; ; await sleep(150)) {
    if ((await find(`label == '${label}'`)).some(Boolean)) return true;
    if (Date.now() > end) return false;
  }
};
const ROWS = ['Retainer', 'Office rental', 'Add pay', 'Base pay', 'Quarterly'].map((name) => `label BEGINSWITH '${name}'`).join(' OR ');
/** Where a place is in the bar. The chosen one is wider, so they move. */
const tab = async (name: string): Promise<[number, number]> => {
  const at = (await find(`label BEGINSWITH '${name}'`)).filter((one) => one && one.y > 770 && one.width > 20)[0];
  if (!at) throw new Error(`no ${name} in the bar`);
  return [at.x + at.width / 2, at.y + at.height / 2];
};
const openTab = async (name: string) => touch(...tapAt(...(await tab(name))));
const tapRow = async () => {
  const at = (await find(ROWS)).filter((one) => one && one.x >= -40 && one.x + one.width < 445 && one.width < 400 && one.height < 90 && one.y > 185 && one.y + one.height < 770)[0];
  if (!at) return undefined;
  await touch(...tapAt(at.x + at.width / 2, at.y + at.height / 2));
  const opened = await has('Back to Incomes');
  if (opened) {
    const back = (await find(`label == 'Back to Incomes'`))[0];
    await sleep(500);
    await touch(...tapAt(back.x + 30, back.y + back.height / 2));
    await sleep(900);
  }
  return opened;
};
const ready = async () => {
  for (let i = 0; i < 30; i++, await sleep(1000)) if (await tab('Incomes').catch(() => undefined)) return;
  execSync('xcrun simctl io booted screenshot shots/not-ready.png', { stdio: 'ignore' });
  console.log(String(await call(`${S}/source`)).slice(0, 15_000));
  throw new Error('not ready');
};
let bad = 0;
const check = async (name: string) => {
  console.log(new Date().toISOString().slice(11, 23));
  await sleep(2500);
  const first = await tapRow();
  if (first === undefined) return console.log(`  ${name}: no row in sight`);
  if (first) return console.log(`  ${name}: ok`);
  const second = await tapRow();
  if (bad++ < 12) execSync(`xcrun simctl io booted screenshot shots/dead-${bad}.png`, { stdio: 'ignore' });
  await touch(...flick(false)); await sleep(2500);
  console.log(`DEAD ${name}: tap again ${second ? 'works' : 'DEAD'}, after another flick ${await tapRow()}`);
};
const SCENES: Record<string, () => Promise<unknown>> = {
  'seen before': () => touch(['down',227,618,0],['up'],['wait',368],['down',127,281,0],['move',104,424,290],['wait',349],['up'],['wait',185],['down',166,556,0],['move',145,691,175],['move',49,688,79],['move',321,250,305],['wait',88],['up'],['wait',94]),
  'slide caught by a finger': () => touch(['down', 300, 500, 0], ['move', 200, 500, 100], ['up'], ['wait', 60], ['down', 200, 500, 0], ['wait', 300], ['up']),
  'slide caught and pulled down': () => touch(['down', 300, 500, 0], ['move', 200, 500, 100], ['up'], ['wait', 60], ['down', 200, 400, 0], ['move', 200, 600, 200], ['up']),
  plain: () => touch(...flick()),
  'tap stops it': () => touch(...flick(), ['wait', 200], ...tapAt(200, 500)),
  'caught, held, let go': () => touch(...flick(), ['wait', 200], ['down', 200, 500, 0], ['wait', 300], ['move', 200, 470, 500], ['wait', 400], ['up']),
  'caught on the way up, held, let go': () => touch(...flick(false), ['wait', 200], ['down', 200, 500, 0], ['wait', 300], ['move', 200, 530, 500], ['wait', 400], ['up']),
  'caught sideways': () => touch(...flick(), ['wait', 200], ['down', 200, 500, 0], ['move', 130, 500, 200], ['move', 200, 500, 300], ['wait', 200], ['up']),
  'sideways then down': () => touch(['down', 200, 500, 0], ['move', 150, 500, 150], ['move', 200, 300, 200], ['up']),
  'down then sideways': () => touch(['down', 200, 500, 0], ['move', 200, 430, 150], ['move', 80, 430, 200], ['up']),
  'other tab while it scrolls': async () => { const at = await tab('Expenses'); await touch(...flick(), ['wait', 100], ...tapAt(...at)); await sleep(1200); await openTab('Incomes'); },
  'same tab while it scrolls': async () => { const at = await tab('Incomes'); await touch(...flick(), ['wait', 100], ...tapAt(...at)); },
  'same tab, then caught': async () => { const at = await tab('Incomes'); await touch(...flick(), ['wait', 1500], ...tapAt(...at), ['wait', 120], ...tapAt(200, 500)); },
  'swiped away while it scrolls': async () => { await touch(...flick(), ['wait', 150], ['down', 330, 500, 0], ['move', 60, 500, 120], ['up']); await sleep(1200); await openTab('Incomes'); },
  'two fingers': () => call(`${S}/actions`, { actions: [actions([['down', 120, 600, 0], ['move', 120, 400, 150], ['up']]), actions([['down', 280, 600, 0], ['wait', 60], ['move', 280, 400, 150], ['up']], 'f2')] }),
  'form opened and closed while it scrolls': () => touch(...flick(), ['wait', 120], ...tapAt(200, 420), ['wait', 30], ...tapAt(200, 420)),
};
const random = () => {
  const r = (a: number, b: number) => Math.round(a + Math.random() * (b - a));
  const steps: Step[] = [];
  for (let i = r(2, 5); i > 0; i--) {
    steps.push(['down', r(40, 360), r(250, 740), 0]);
    for (let j = r(0, 3); j > 0; j--) steps.push(['move', r(20, 380), r(200, 760), r(40, 400)]);
    if (Math.random() < 0.3) steps.push(['wait', r(50, 400)]);
    steps.push(['up'], ['wait', r(30, 600)]);
  }
  return steps;
};
await start(); await ready(); await openTab('Incomes'); await sleep(1500);
console.log('rows', JSON.stringify(await find(ROWS)));
const guard = async (name: string, act: () => Promise<unknown>) => {
  try { await act(); await check(name); } catch (error) { console.log(`  ${name}: ${String(error).slice(0, 200)}`); await start(); await ready(); await openTab('Incomes'); await sleep(1500); }
};
for (let round = 0; round < 3; round++) for (const [name, act] of Object.entries(SCENES)) await guard(name, act);
for (const end = Date.now() + 6 * 60_000; Date.now() < end; ) {
  const steps = random();
  await guard(`random ${JSON.stringify(steps)}`, async () => {
    await touch(...steps); await sleep(800);
    for (const label of ['Back to Incomes', 'Close', 'Done']) for (const at of await find(`label == '${label}'`)) if (at) { await touch(...tapAt(at.x + 20, at.y + at.height / 2)); await sleep(900); break; }
    await openTab('Incomes'); await sleep(800);
  });
}
console.log(`dead: ${bad}`);
process.exit(0);
