// Connected apps on the real server, with a made-up Trading 212.
import { randomBytes } from 'node:crypto';
import { readFile, stat, writeFile } from 'node:fs/promises';

import { SETTINGS_ID, uuidv7 } from '@love/core';
import { afterEach, beforeEach, expect, test } from 'vitest';

import { ACCOUNT, TestServer } from './server';
import { TRADING_212_KEYS } from './trading212';

let server: TestServer;
beforeEach(async () => {
  server = await TestServer.start();
});
afterEach(() => server.remove());

async function ask(method: string, path = '', body?: unknown, headers: Record<string, string> = server.signedIn) {
  const response = await fetch(`${server.url}/api/v1/connections${path}`, {
    method,
    headers: { ...headers, ...(body !== undefined && { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  // Whatever happens, the keys never come back.
  expect(text).not.toContain('made-up');
  return { status: response.status, ...JSON.parse(text) };
}
const connect = () => ask('PUT', '/trading212', { keys: TRADING_212_KEYS });
/** As if the last refresh was long ago. */
const later = () => server.query('UPDATE connections SET refreshed_at = refreshed_at - 60000');

test('connects, refreshes and disconnects', async () => {
  expect(await ask('GET')).toEqual({ status: 200, canConnect: true, connections: [], returns: { returns: [], requests: 0 } });
  const connected = await connect();
  expect(connected).toMatchObject({ status: 200, connections: [{ service: 'trading212', requests: 4, lastRequests: 4, data: { currency: 'EUR', value: 10_000_00, cash: 250_00, dividends: 12_40, gain: 1_000_00 } }] });
  expect(connected.connections[0].data.holdings).toHaveLength(5);

  // Looking asks nobody, and neither does a refresh right after another one.
  await ask('GET');
  await ask('POST', '/trading212/refresh');
  expect(server.trading212.asked).toHaveLength(4);

  await later();
  server.trading212.total = 11_000;
  expect(await ask('POST', '/trading212/refresh')).toMatchObject({ connections: [{ requests: 8, data: { value: 11_000_00 } }] });

  expect(await ask('DELETE', '/trading212')).toMatchObject({ status: 200, connections: [] });
  expect(await server.query('SELECT * FROM connections')).toEqual([]);
  expect(await ask('POST', '/trading212/refresh')).toMatchObject({ status: 422, message: 'Trading 212 isn’t connected. Connect it in Settings.' });
  // Trading 212 counts on, so Love does too.
  expect(await connect()).toMatchObject({ connections: [{ requests: 12 }] });
});

test('the euro rate comes with a refresh, and the last one stays when there is no new one', async () => {
  server.trading212.euro = undefined;
  expect((await connect()).connections[0].data.rate).toBeUndefined();
  server.trading212.euro = 25;
  await later();
  expect(await ask('POST', '/trading212/refresh')).toMatchObject({ connections: [{ requests: 8, data: { rate: { currency: 'EUR', perUnit: 25, on: '2026-12-28' } } }] });
  server.trading212.euro = undefined;
  await later();
  expect(await ask('POST', '/trading212/refresh')).toMatchObject({ status: 200, connections: [{ data: { rate: { perUnit: 25 } } }] });
  expect(await server.query(`SELECT count FROM service_requests WHERE service = 'cnb'`)).toEqual([{ count: 3 }]);
});

test('says what is wrong, and keeps what was there', async () => {
  expect(await ask('PUT', '/trading212', { keys: { ...TRADING_212_KEYS, secret: 'wrong' } })).toMatchObject({ status: 422, message: expect.stringContaining('doesn’t accept this key') });
  for (const body of [{}, { keys: { key: 'only-one' } }, { keys: null }]) expect(await ask('PUT', '/trading212', body)).toMatchObject({ status: 422, message: expect.stringContaining('isn’t complete') });
  expect(await ask('PUT', '/other', { keys: {} })).toMatchObject({ status: 400 });
  expect(await ask('PUT', '/constructor', { keys: {} })).toMatchObject({ status: 400 });
  await connect();
  await later();
  server.trading212.broken = 500;
  // Not as 401, which would sign the person out of Love.
  expect(await ask('POST', '/trading212/refresh')).toMatchObject({ status: 422, message: 'Trading 212 doesn’t work now. Try again later.' });
  expect(await ask('GET')).toMatchObject({ connections: [{ requests: 6, data: { value: 10_000_00 } }] });
});

test('each person has their own, and nobody without signing in', async () => {
  await connect();
  expect((await ask('GET', '', undefined, {})).status).toBe(401);
  await server.stop();
  await server.start({ SIGN_UP: 'open' });
  const { token } = await (await server.post('/account', { ...ACCOUNT, email: 'other@example.com', device: true })).json();
  const other = { Authorization: `Bearer ${token}` };
  expect(await ask('GET', '', undefined, other)).toMatchObject({ connections: [] });
  expect((await ask('POST', '/trading212/refresh', undefined, other)).status).toBe(422);
  await ask('DELETE', '/trading212', undefined, other);
  expect(await ask('GET')).toMatchObject({ connections: [{ service: 'trading212' }] });
  // Encrypted for one person: keys that were copied to another one don't open.
  await server.query(`INSERT INTO connections SELECT u.id, service, keys, saved, 0, 4 FROM connections, users u WHERE u.email = 'other@example.com'`);
  expect(await ask('POST', '/trading212/refresh', undefined, other)).toMatchObject({ status: 422, message: expect.stringContaining('can’t read the saved key') });
});

test('a backup has what was typed in, and nothing of a connected app', async () => {
  const autoInvest = { currency: 'EUR', monthly: 200_00, day: 5, from: '2027-02', overrides: [{ from: '2027-05', to: '2027-07', monthly: 0 }], goal: 1, until: '2040-01-01', split: [] };
  const save = (value: unknown) => server.post('/edits', { editId: uuidv7(Date.now(), randomBytes(10)), edits: [{ kind: 'settings', id: SETTINGS_ID, fields: { autoInvest: value } }] }, server.signedIn);
  const saved = async (one: TestServer) => (await (await fetch(`${one.url}/api/v1/objects/settings`, { headers: one.signedIn })).json()).objects[0].fields.autoInvest;
  await connect();
  expect((await save(autoInvest)).status).toBe(200);
  const { changes } = await (await fetch(`${server.url}/api/v1/changes?after=0`, { headers: server.signedIn })).json();
  expect(JSON.stringify(changes)).not.toMatch(/made-up|World shares|10000/);

  // On the same account, the app stays connected.
  await save({ ...autoInvest, monthly: 1 });
  expect((await server.post('/backup', { changes }, server.signedIn)).status).toBe(200);
  expect(await saved(server)).toEqual(autoInvest);
  expect(await ask('GET')).toMatchObject({ connections: [{ service: 'trading212', data: { value: 10_000_00 } }] });
  await later();
  expect((await ask('POST', '/trading212/refresh')).status).toBe(200);

  // On another server, AutoInvest is there and the app has to be connected again.
  const other = await TestServer.start();
  try {
    expect((await other.post('/backup', { changes }, other.signedIn)).status).toBe(200);
    expect(await saved(other)).toEqual(autoInvest);
    expect(await (await fetch(`${other.url}/api/v1/connections`, { headers: other.signedIn })).json()).toMatchObject({ connections: [] });
    expect(other.trading212.asked).toEqual([]);
  } finally {
    await other.remove();
  }
});

test('returns come from Yahoo Finance once a month, for each person', async () => {
  const headers = server.signedIn;
  const update = (symbols: unknown, as: Record<string, string> = headers) => server.post('/returns', { currency: 'EUR', symbols }, as).then(async (response) => ({ status: response.status, ...(await response.json()) }));
  const search = (text: string, as: Record<string, string> = headers) => fetch(`${server.url}/api/v1/instruments?${new URLSearchParams({ search: text })}`, { headers: as }).then(async (response) => ({ status: response.status, ...(await response.json()) }));
  expect(await search('world')).toEqual({ status: 200, found: [{ symbol: 'WRLD.DE', name: 'World Shares UCITS ETF EUR (Acc)', exchange: 'XETRA' }] });
  expect(await update(['WRLD.DE', 'YONG.MI'])).toMatchObject({ status: 200, returns: { requests: 3, returns: [{ symbol: 'YONG.MI', since: expect.any(String) }, { symbol: 'WRLD.DE', yearlyReturn: 0.1, old: false }] } });
  expect(await update(['WRLD.DE'])).toMatchObject({ returns: { requests: 3 } });

  // One that fails is still old, and the others stay.
  server.trading212.yahooWorks = false;
  expect(await update(['EURP.DE'])).toMatchObject({ status: 200, returns: { requests: 4, returns: [{}, {}] } });
  expect(await search('world')).toMatchObject({ status: 422, message: expect.stringContaining('Yahoo Finance didn’t answer') });
  expect((await update('WRLD.DE')).status).toBe(422);
  expect([(await update(['WRLD.DE'], {})).status, (await search('world', {})).status]).toEqual([401, 401]);
  expect(server.trading212.askedYahoo).toEqual(['search', 'WRLD.DE', 'YONG.MI', 'EURP.DE', 'search']);

  await server.stop();
  await server.start({ SIGN_UP: 'open' });
  const { token } = await (await server.post('/account', { ...ACCOUNT, email: 'other@example.com', device: true })).json();
  expect(await ask('GET', '', undefined, { Authorization: `Bearer ${token}` })).toMatchObject({ returns: { returns: [], requests: 0 } });
  expect((await ask('GET')).returns.returns).toHaveLength(2);
});

test('the keys are encrypted, with a key that only the server can read', async () => {
  await connect();
  const [{ keys, everything }] = (await server.query<{ keys: Buffer; everything: string }>('SELECT keys, row_to_json(connections)::text AS everything FROM connections')) as [{ keys: Buffer; everything: string }];
  expect(keys.toString('latin1') + everything).not.toMatch(/made-up/);
  expect((await stat(server.keyFile)).mode & 0o777).toBe(0o600);

  // It still opens after a restart.
  const secret = await readFile(server.keyFile, 'utf8');
  await server.stop();
  await server.start();
  expect(await readFile(server.keyFile, 'utf8')).toBe(secret);
  await later();
  expect((await ask('POST', '/trading212/refresh')).status).toBe(200);

  // The file was lost. The portfolio is still there, and connecting again works.
  await server.stop();
  await writeFile(server.keyFile, Buffer.alloc(32, 1).toString('base64'));
  await server.start();
  await later();
  expect(await ask('POST', '/trading212/refresh')).toMatchObject({ status: 422, message: expect.stringContaining('connect it again') });
  expect((await connect()).status).toBe(200);
});

test('without a place for its key, the server takes no keys', async () => {
  await server.stop();
  await server.start({ KEY_FILE: '' });
  expect(await ask('GET')).toMatchObject({ canConnect: false });
  expect(await connect()).toMatchObject({ status: 422, message: expect.stringContaining('KEY_FILE') });
  expect(server.trading212.asked).toEqual([]);
});
