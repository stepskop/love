// Signing in, tested over the network with the real server.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

import { uuidv7 } from '@love/core';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { Accounts } from '../server/src/accounts';
import { Store } from '../server/src/store';
import { ACCOUNT, TestServer } from './server';

const DAY = 24 * 60 * 60 * 1000;
const OTHER = { email: 'other@example.com', password: 'another long password' };
const newId = () => uuidv7(Date.now(), randomBytes(10));
const messageOf = async (response: Response) => (await response.json()).message as string;

let server: TestServer;
beforeEach(async () => {
  server = await TestServer.start({ account: false });
});
afterEach(() => server.remove());

const about = async () => (await fetch(`${server.url}/api/v1/server`)).json();
const get = (path: string, headers: Record<string, string>) => fetch(`${server.url}/api/v1${path}`, { headers });
const cookieOf = (response: Response) => response.headers.get('set-cookie')!.split(';')[0]!;
const bearer = async (response: Response) => ({ Authorization: `Bearer ${(await response.json()).token}` });

describe('creating an account', () => {
  test('the first person can, and nobody after', async () => {
    expect(await about()).toEqual({ name: 'Love', signUp: 'first' });
    const made = await server.post('/account', { email: ' Me@Example.com ', password: ACCOUNT.password });
    expect(await made.json()).toEqual({ id: expect.any(String), email: ACCOUNT.email }); // No token, because no script in a browser should see it.
    expect(made.headers.get('set-cookie')).toMatch(/^love_session=[\w-]{43}; Path=\/api; Max-Age=7776000; HttpOnly; SameSite=Strict$/);
    expect(await about()).toEqual({ name: 'Love', signUp: 'nobody' });
    const refused = await server.post('/account', OTHER);
    expect([refused.status, await messageOf(refused)]).toEqual([403, 'This server takes no new accounts. Sign in instead.']);
  });

  test('of two people at the same time, one gets the first account', async () => {
    const answers = await Promise.all([ACCOUNT, OTHER].map((account) => server.post('/account', account)));
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 403]);
    expect(await server.query('SELECT email FROM users')).toHaveLength(1);
  });

  test('everyone can on an open server, and each sees only their own data', async () => {
    await server.stop();
    await server.start({ SIGN_UP: 'open' });
    const [me, other] = await Promise.all([ACCOUNT, OTHER].map(async (account) => bearer(await server.post('/account', { ...account, device: true }))));
    expect(await about()).toEqual({ name: 'Love', signUp: 'anyone' });
    const id = newId();
    expect((await server.post('/edits', { editId: newId(), edits: [{ kind: 'income_item', id, fields: { name: 'Mine' } }] }, me)).status).toBe(200);
    for (const path of ['/objects/income_item', '/changes', `/objects/income_item/${id}/history`]) {
      expect(JSON.stringify(await (await get(path, other!)).json())).not.toContain('Mine');
    }
    expect(JSON.stringify(await (await get('/objects/income_item', me!)).json())).toContain('Mine');
    const again = await server.post('/account', { ...ACCOUNT, password: 'x'.repeat(12) });
    expect([again.status, await messageOf(again)]).toEqual([409, 'There already is an account with this email. Sign in instead.']);
  });

  test('takes over the data from before there were accounts', async () => {
    const before = '00000000-0000-7000-8000-000000000001';
    await server.query('INSERT INTO users (id) VALUES ($1)', [before]);
    expect(await about()).toMatchObject({ signUp: 'first' });
    await server.post('/account', ACCOUNT);
    expect(await server.query('SELECT id, email FROM users')).toEqual([{ id: before, email: ACCOUNT.email }]);
  });

  test.each<[string, object, string]>([
    ['a short password', { password: 'x'.repeat(11) }, 'at least 12'],
    ['a very long password', { password: 'x'.repeat(201) }, 'at most 200'],
    ['no password', { password: undefined }, 'password'],
    ['half an email', { email: 'me@example' }, 'whole email'],
    ['a character that Postgres refuses', { email: 'a\u0000@example.com' }, 'whole email'],
  ])('refuses %s', async (_, wrong, message) => {
    const answer = await server.post('/account', { ...ACCOUNT, ...wrong });
    expect([answer.status, await messageOf(answer)]).toEqual([400, expect.stringContaining(message)]);
    expect((await server.post('/account', null)).status).toBe(400);
  });
});

describe('signing in', () => {
  beforeEach(() => server.post('/account', ACCOUNT));

  test('everything needs it', async () => {
    const paths = ['/state', '/changes', '/objects/income_item', `/objects/income_item/${newId()}/history`, '/session'];
    for (const path of paths) expect((await get(path, {})).status, path).toBe(401);
    const wrong: Record<string, string>[] = [{ Authorization: 'Bearer wrong' }, { Cookie: 'love_session=wrong' }, { Cookie: 'love_session=' }];
    for (const headers of wrong) expect((await get('/state', headers)).status).toBe(401);
    for (const path of ['/changes', '/edits']) expect((await server.post(path, {})).status, path).toBe(401);
  });

  test('works with a cookie in a browser and with a token in the apps', async () => {
    const browser = await server.post('/session', ACCOUNT);
    expect(await (await get('/session', { Cookie: `other=1; ${cookieOf(browser)}` })).json()).toMatchObject({ email: ACCOUNT.email });
    const device = await server.post('/session', { ...ACCOUNT, device: true });
    expect(device.headers.get('set-cookie')).toBeNull();
    expect((await get('/session', await bearer(device))).status).toBe(200);
    // Behind a proxy with https, the cookie is only for https.
    const secure = await server.post('/session', ACCOUNT, { 'X-Forwarded-Proto': 'https' });
    expect(secure.headers.get('set-cookie')).toMatch(/; Secure$/);
  });

  test('another website can’t sign anyone in or out', async () => {
    const headers = { 'Sec-Fetch-Site': 'cross-site' };
    expect((await server.post('/session', ACCOUNT, headers)).status).toBe(403);
    expect((await fetch(`${server.url}/api/v1/session`, { method: 'DELETE', headers })).status).toBe(403);
  });

  test('signing out ends only that session', async () => {
    const [here, there] = [cookieOf(await server.post('/session', ACCOUNT)), cookieOf(await server.post('/session', ACCOUNT))];
    const out = await fetch(`${server.url}/api/v1/session`, { method: 'DELETE', headers: { Cookie: here } });
    expect([out.status, out.headers.get('set-cookie')]).toEqual([204, expect.stringContaining('Max-Age=0')]);
    expect((await get('/state', { Cookie: here })).status).toBe(401);
    expect((await get('/state', { Cookie: there })).status).toBe(200);
  });

  test('says the same for a wrong password and an unknown email', async () => {
    const answers = [await server.post('/session', { ...ACCOUNT, password: 'wrong' }), await server.post('/session', OTHER)];
    for (const answer of answers) expect([answer.status, await messageOf(answer)]).toEqual([401, 'The email or the password is wrong.']);
  });

  test('stops after ten wrong passwords, also when they are sent at once', async () => {
    const answers = await Promise.all(Array.from({ length: 15 }, () => server.post('/session', { ...ACCOUNT, password: 'wrong' })));
    expect(answers.filter(({ status }) => status === 401)).toHaveLength(10);
    const refused = await server.post('/session', ACCOUNT);
    expect([refused.status, await messageOf(refused)]).toEqual([429, 'Too many wrong passwords. Try again in 15 minutes.']);
    // A new password lets the owner in at once.
    expect(await resetPassword(ACCOUNT.email, 'a new long password')).toMatchObject({ code: 0 });
    expect((await server.post('/session', { ...ACCOUNT, password: 'a new long password' })).status).toBe(200);
  });

  test('never saves a password or a token that could be used', async () => {
    const { token } = await (await server.post('/session', { ...ACCOUNT, device: true })).json();
    const [saved] = await server.query("SELECT (SELECT string_agg(users::text, '') FROM users) || (SELECT string_agg(sessions::text, '') FROM sessions) AS all");
    expect(saved!.all).toContain('$argon2id$v=19$m=19456,t=2,p=1$');
    expect(saved!.all).not.toContain(ACCOUNT.password);
    expect(saved!.all).not.toContain(token);
    expect(saved!.all).not.toContain(Buffer.from(token, 'base64url').toString('hex'));
  });
});

test('a session ends after 90 days without use, and lasts longer when it is used', async () => {
  let now = Date.now();
  const store = await Store.open(server.databaseUrl, { now: () => now, randomBytes });
  try {
    const accounts = new Accounts(store, false, () => now);
    const { token } = await accounts.signUp(ACCOUNT);
    expect(await accounts.find(token)).toMatchObject({ renewed: false });
    now += 89 * DAY;
    expect(await accounts.find(token)).toMatchObject({ email: ACCOUNT.email, renewed: true });
    now += 89 * DAY;
    expect(await accounts.find(token)).toBeDefined();
    now += 91 * DAY;
    expect(await accounts.find(token)).toBeUndefined();
  } finally {
    await store.close();
  }
});

describe('the reset-password command', () => {
  test('sets a new password and signs out everywhere', async () => {
    const device = await bearer(await server.post('/account', { ...ACCOUNT, device: true }));
    expect(await resetPassword(' ME@example.com', 'a new long password')).toMatchObject({ code: 0 });
    expect((await get('/state', device)).status).toBe(401);
    expect((await server.post('/session', ACCOUNT)).status).toBe(401);
    expect((await server.post('/session', { ...ACCOUNT, password: 'a new long password' })).status).toBe(200);
  });

  test('says what is wrong', async () => {
    expect(await resetPassword(ACCOUNT.email, 'a new long password')).toEqual({ code: 1, output: 'There is no account with the email me@example.com.\n' });
    await server.post('/account', ACCOUNT);
    expect(await resetPassword(ACCOUNT.email, 'short')).toEqual({ code: 1, output: 'The password needs at least 12 characters.\n' });
    expect(await resetPassword(ACCOUNT.email, '')).toMatchObject({ code: 1 });
  });
});

function resetPassword(email: string, password: string): Promise<{ code: number | null; output: string }> {
  const child = spawn(process.execPath, [join(import.meta.dirname, '../dist/server.cjs'), 'reset-password', email], {
    env: { ...process.env, DATABASE_URL: server.databaseUrl },
  });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (part) => (output += part));
  child.stdin.end(password && `${password}\n`);
  return new Promise((resolve) => child.on('close', (code) => resolve({ code, output })));
}
