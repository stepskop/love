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
    expect(await made.json()).toEqual({ id: expect.any(String), email: ACCOUNT.email, admin: true }); // No token, because no script in a browser should see it.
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

describe('deleting the data of an account', () => {
  const seqOf = async (who: Record<string, string>) => (await (await get('/state', who)).json()).seq as number;
  const enter = async (path: string, account: object) => bearer(await server.post(path, { ...account, device: true }));

  test('the account stays, also as the admin, and nobody else’s data is touched', async () => {
    const me = await enter('/account', ACCOUNT);
    await server.post('/admin/users', OTHER, me);
    const other = await enter('/session', OTHER);
    for (const who of [me, other]) await server.post('/edits', { editId: newId(), edits: [{ kind: 'income_item', id: newId(), fields: { name: 'Mine' } }] }, who);
    const [before] = await server.query<{ id: string }>('SELECT id FROM users WHERE admin');
    await server.query(`INSERT INTO service_requests VALUES ('${before!.id}', 'trading212', '2027-01', 7)`);
    await server.query(`INSERT INTO instrument_returns VALUES ('${before!.id}', '[]')`);

    const answer = await server.post('/delete-data', { password: ACCOUNT.password }, me);
    expect([answer.status, answer.headers.get('set-cookie')]).toEqual([204, expect.stringContaining('Max-Age=0')]);
    expect((await get('/session', me)).status).toBe(401);
    expect(await seqOf(other)).toBeGreaterThan(0);
    const again = await server.post('/session', { ...ACCOUNT, device: true });
    const session = await again.json();
    expect(session).toMatchObject({ email: ACCOUNT.email, admin: true });
    expect(session.id).not.toBe(before!.id);
    expect(await seqOf({ Authorization: `Bearer ${session.token}` })).toBe(0);
    expect(await server.query('SELECT email FROM users')).toHaveLength(2);
    expect(await server.query('SELECT * FROM instrument_returns')).toEqual([]);
    // The limit of a service goes on.
    expect(await server.query('SELECT user_id, count FROM service_requests')).toEqual([{ user_id: session.id, count: 7 }]);
  });

  test('needs a session, the password, and everything on the device that keeps a copy', async () => {
    const me = await enter('/account', ACCOUNT);
    await server.post('/edits', { editId: newId(), edits: [{ kind: 'income_item', id: newId(), fields: { name: 'Mine' } }] }, me);
    const seq = await seqOf(me);
    expect((await server.post('/delete-data', { password: ACCOUNT.password })).status).toBe(401);
    expect((await server.post('/delete-data', {}, me)).status).toBe(400);
    const wrong = await server.post('/delete-data', { password: 'wrong' }, me);
    expect([wrong.status, await messageOf(wrong)]).toEqual([403, 'The password is wrong.']);
    expect((await server.post('/delete-data', { password: ACCOUNT.password, seq: seq - 1 }, me)).status).toBe(409);
    expect(await seqOf(me)).toBe(seq);
    expect((await server.post('/delete-data', { password: ACCOUNT.password, seq }, me)).status).toBe(204);
  });

  test('wrong passwords count together with signing in', async () => {
    const me = await enter('/account', ACCOUNT);
    for (let i = 0; i < 10; i++) await server.post('/delete-data', { password: 'wrong' }, me);
    expect((await server.post('/delete-data', { password: ACCOUNT.password }, me)).status).toBe(429);
    expect((await server.post('/session', ACCOUNT)).status).toBe(429);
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

describe('the admin', () => {
  type Headers = Record<string, string>;
  let me: Headers;
  beforeEach(async () => {
    me = await bearer(await server.post('/account', { ...ACCOUNT, device: true }));
  });
  const ask = (method: string, path: string, headers: Headers, body?: unknown) =>
    fetch(`${server.url}/api/v1/admin${path}`, { method, headers: { ...headers, ...(body !== undefined && { 'Content-Type': 'application/json' }) }, body: JSON.stringify(body) });
  const people = async (response: Response | Promise<Response>) => {
    const answer = await response;
    expect(answer.status).toBe(200);
    return answer.json();
  };
  const addOther = async () => (await people(ask('POST', '/users', me, OTHER))).added as string;
  const signInOther = (password = OTHER.password) => server.post('/session', { email: OTHER.email, password, device: true });
  const invite = async (body: object = {}) => (await people(ask('POST', '/invites', me, body))).added as string;
  const problem = async (response: Response) => [response.status, await messageOf(response)];

  test('is the first person, and nobody else', async () => {
    expect(await (await get('/session', me)).json()).toMatchObject({ admin: true });
    const id = await addOther();
    const other = await bearer(await signInOther());
    expect(await (await get('/session', other)).json()).toMatchObject({ id, admin: false });
    const code = await invite();
    const all: [string, string, unknown?][] = [
      ['GET', ''], ['POST', '/users', { ...OTHER, email: 'third@example.com' }], ['PUT', `/users/${id}/password`, { password: 'x'.repeat(12) }], ['DELETE', `/users/${id}`],
      ['POST', '/invites', {}], ['DELETE', `/invites/${code}`], ['PUT', `/invites/${code}`],
    ];
    for (const [method, path, body] of all) {
      expect((await ask(method, path, other, body)).status, `${method} ${path}`).toBe(403);
      expect((await ask(method, path, {}, body)).status, `${method} ${path}`).toBe(401);
    }
    expect((await people(ask('GET', '', me))).users).toHaveLength(2);
  });

  test('sees everyone, and when they last used Love', async () => {
    const id = await addOther();
    const before = await people(ask('GET', '', me));
    expect(before).toEqual({
      users: [{ id: expect.any(String), email: ACCOUNT.email, admin: true, usedAt: expect.any(Number) }, { id, email: OTHER.email, admin: false }],
      invites: [],
    });
    const other = await bearer(await signInOther());
    await fetch(`${server.url}/api/v1/session`, { method: 'DELETE', headers: other });
    expect((await people(ask('GET', '', me))).users[1].usedAt).toBeGreaterThan(Date.now() - 60_000);
  });

  test('adds a user, but not twice', async () => {
    await addOther();
    expect((await signInOther()).status).toBe(200);
    expect(await problem(await ask('POST', '/users', me, OTHER))).toEqual([409, 'There already is an account with this email.']);
    expect(await problem(await ask('POST', '/users', me, { email: 'third@example.com', password: 'short' }))).toEqual([400, 'The password needs at least 12 characters.']);
    expect((await ask('POST', '/users', me, null)).status).toBe(400);
  });

  test('changes a password, which signs that person out everywhere', async () => {
    const id = await addOther();
    const other = await bearer(await signInOther());
    expect((await ask('PUT', `/users/${id}/password`, me, { password: 'short' })).status).toBe(400);
    expect((await get('/state', other)).status).toBe(200);
    await people(ask('PUT', `/users/${id}/password`, me, { password: 'a new long password' }));
    expect((await get('/state', other)).status).toBe(401);
    expect((await signInOther()).status).toBe(401);
    expect((await signInOther('a new long password')).status).toBe(200);
    expect((await ask('PUT', `/users/${newId()}/password`, me, { password: 'a new long password' })).status).toBe(404);
  });

  test('changes their own password and stays signed in only here', async () => {
    const there = await bearer(await server.post('/session', { ...ACCOUNT, device: true }));
    const { id } = await (await get('/session', me)).json();
    await people(ask('PUT', `/users/${id}/password`, me, { password: 'a new long password' }));
    expect([(await get('/state', me)).status, (await get('/state', there)).status]).toEqual([200, 401]);
  });

  test('deletes a user with everything of theirs, and nothing of anyone else', async () => {
    const id = await addOther();
    const other = await bearer(await signInOther());
    for (const headers of [me, other]) {
      expect((await server.post('/edits', { editId: newId(), edits: [{ kind: 'income_item', id: newId(), fields: { name: 'Pay' } }] }, headers)).status).toBe(200);
    }
    await server.query("INSERT INTO connections (user_id, service, keys, saved, refreshed_at, last_requests) VALUES ($1, 'trading212', '', '{}', 1, 1)", [id]);
    expect((await people(ask('DELETE', `/users/${id}`, me))).users).toHaveLength(1);
    expect((await get('/state', other)).status).toBe(401);
    expect((await signInOther()).status).toBe(401);
    for (const table of ['changes', 'objects', 'sessions', 'connections']) {
      expect(await server.query(`SELECT 1 FROM ${table} WHERE user_id = $1`, [id]), table).toEqual([]);
    }
    expect((await (await get('/objects/income_item', me)).json()).objects).toHaveLength(1);
    expect((await ask('DELETE', `/users/${id}`, me)).status).toBe(404);
  });

  test('can’t delete themselves', async () => {
    const { id } = await (await get('/session', me)).json();
    expect((await ask('DELETE', `/users/${id}`, me)).status).toBe(404);
    expect((await get('/state', me)).status).toBe(200);
  });

  test('invites one email, once', async () => {
    const code = await invite({ email: ' Other@example.com' });
    expect((await people(ask('GET', '', me))).invites).toEqual([{ code, email: OTHER.email, worksUntil: expect.any(Number) }]);
    expect(await (await get(`/invites/${code}`, {})).json()).toEqual({ email: OTHER.email });
    expect(await problem(await server.post('/account', { ...OTHER, email: 'third@example.com', invite: code }))).toEqual([400, 'This invite is only for other@example.com.']);
    const made = await server.post('/account', { ...OTHER, invite: code });
    expect(await made.json()).toEqual({ id: expect.any(String), email: OTHER.email, admin: false });
    expect((await get(`/invites/${code}`, {})).status).toBe(404);
    expect((await people(ask('GET', '', me))).invites).toEqual([]);
    expect(await problem(await ask('POST', '/invites', me, { email: OTHER.email }))).toEqual([409, 'There already is an account with this email.']);
  });

  test('of two people with the same link, one gets an account', async () => {
    const code = await invite();
    expect(await (await get(`/invites/${code}`, {})).json()).toEqual({});
    // An email that is taken doesn't use the invite up.
    expect((await server.post('/account', { ...ACCOUNT, invite: code })).status).toBe(409);
    const answers = await Promise.all(['a@example.com', 'b@example.com'].map((email) => server.post('/account', { ...OTHER, email, invite: code })));
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 404]);
    expect(await server.query('SELECT 1 FROM users')).toHaveLength(2);
  });

  test('an invite can be removed and brought back', async () => {
    const code = await invite();
    expect((await people(ask('DELETE', `/invites/${code}`, me))).invites).toEqual([]);
    expect((await get(`/invites/${code}`, {})).status).toBe(404);
    expect((await server.post('/account', { ...OTHER, invite: code })).status).toBe(404);
    expect((await people(ask('PUT', `/invites/${code}`, me))).invites).toHaveLength(1);
    expect((await server.post('/account', { ...OTHER, invite: code })).status).toBe(200);
    for (const wrong of ['x', newId(), null, {}]) expect((await server.post('/account', { ...OTHER, invite: wrong })).status).toBe(404);
  });

  test('an invite works for 7 days', async () => {
    let now = Date.now();
    const store = await Store.open(server.databaseUrl, { now: () => now, randomBytes });
    try {
      const accounts = new Accounts(store, false, () => now);
      const code = await accounts.addInvite({});
      now += 7 * DAY - 1;
      expect(await accounts.invite(code)).toEqual({});
      now += 1;
      await expect(accounts.signUp({ ...OTHER, invite: code })).rejects.toThrow('no longer works');
      expect((await accounts.people()).invites).toEqual([]);
    } finally {
      await store.close();
    }
  });
});

test('on a server from before there was an admin, it is the first person', async () => {
  await server.stop();
  await server.query("DROP TABLE invites, instrument_returns; ALTER TABLE users DROP COLUMN admin, DROP COLUMN used_at; UPDATE meta SET value = '3' WHERE name = 'version'");
  const [first, second] = ['00000000-0000-7000-8000-000000000001', newId()];
  await server.query("INSERT INTO users (id, email, password) VALUES ($1, 'second@example.com', ''), ($2, 'first@example.com', '')", [second, first]);
  await server.query("INSERT INTO sessions (token_hash, user_id, used_at) VALUES ('a', $1, 5), ('b', $1, 7)", [first]);
  await server.start();
  expect(await server.query('SELECT email, admin, used_at FROM users ORDER BY id')).toEqual([
    { email: 'first@example.com', admin: true, used_at: 7 },
    { email: 'second@example.com', admin: false, used_at: null },
  ]);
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
