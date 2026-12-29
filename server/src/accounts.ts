import { argon2, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

import type { components } from '@love/api-client';

import { BadRequest } from './check';
import type { Store } from './store';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Someone who didn't open Love for this long has to sign in again. */
export const SESSION_DAYS = 90;
const INVITE_DAYS = 7;

/** What OWASP recommends for Argon2id. It takes 19 MB and about 30 ms. */
const COST = { memory: 19_456, passes: 2, parallelism: 1 };
const HASH_BYTES = 32;
const SHORTEST_PASSWORD = 12;
const LONGEST_PASSWORD = 200;
const LONGEST_EMAIL = 254;

const MOST_WRONG = 10;
const WRONG_WITHIN_MS = 15 * 60 * 1000;
/** Every hash takes memory, so they wait for each other, and not too many can wait. */
const MOST_WAITING = 50;

export interface Session {
  userId: string;
  email: string;
  /** The first person on this server. */
  admin: boolean;
}

type People = components['schemas']['People'];

/** Checks passwords, and knows who is signed in. */
export class Accounts {
  readonly #wrong = new Map<string, { count: number; until: number }>();
  #last: Promise<unknown> = Promise.resolve();
  #waiting = 0;

  constructor(
    private readonly store: Store,
    /** Whether anyone can create an account. Otherwise only the first person can. */
    private readonly open: boolean,
    private readonly now: () => number = Date.now,
  ) {}

  /** Who can create an account. */
  async signUpFor(): Promise<'first' | 'anyone' | 'nobody'> {
    if (!(await this.store.hasAccounts())) return 'first';
    return this.open ? 'anyone' : 'nobody';
  }

  /** Creates an account and signs in. Returns the token of the session. An invite works on a closed server too. */
  async signUp(input: unknown): Promise<Session & { token: string }> {
    const { email, password } = checkNew(input);
    const invite = (input as { invite?: unknown }).invite;
    if (invite === undefined) {
      if ((await this.signUpFor()) === 'nobody') throw closed();
    } else {
      const found = await this.invite(invite);
      if (found.email !== undefined && found.email !== email) throw new BadRequest(`This invite is only for ${found.email}.`);
    }
    const added = await this.store.addAccount({
      email,
      password: await this.#oneAtATime(() => hash(password)),
      onlyFirst: !this.open && invite === undefined,
      invite: invite as string | undefined,
    });
    if (added === 'closed') throw closed();
    if (added === 'badInvite') throw badInvite();
    if (added === 'taken') throw refuse(409, 'There already is an account with this email. Sign in instead.');
    return this.#start(added.id, email);
  }

  /** What the invite with this code says. Fails when it doesn't work any more. */
  async invite(code: unknown): Promise<{ email?: string }> {
    const invite = typeof code === 'string' && INVITE_CODE.test(code) ? await this.store.findInvite(code) : undefined;
    if (!invite) throw badInvite();
    return { email: invite.email ?? undefined };
  }

  // For the admin.

  /** Everyone on this server, and the invites that still work. */
  async people(): Promise<People> {
    const [users, invites] = await Promise.all([this.store.users(), this.store.invites()]);
    return {
      users: users.map(({ usedAt, ...user }) => ({ ...user, ...(usedAt !== null && { usedAt }) })),
      invites: invites.map(({ email, ...invite }) => ({ ...invite, ...(email !== null && { email }) })),
    };
  }

  /** Returns the id. */
  async addUser(input: unknown): Promise<string> {
    const { email, password } = checkNew(input);
    const added = await this.store.addAccount({ email, password: await this.#oneAtATime(() => hash(password)), onlyFirst: false });
    if (typeof added === 'string') throw refuse(409, 'There already is an account with this email.');
    return added.id;
  }

  /** Signs that person out everywhere. The one who changes their own password stays signed in with `token`. */
  async changePassword(userId: string, input: unknown, token: string): Promise<void> {
    const password = (input as { password?: unknown } | null)?.password;
    if (typeof password !== 'string') throw new BadRequest('Enter a password.');
    const wrong = passwordProblem(password);
    if (wrong) throw new BadRequest(wrong);
    if (!(await this.store.setPassword(userId, await this.#oneAtATime(() => hash(password)), digest(token)))) throw noUser();
  }

  async deleteUser(userId: string): Promise<void> {
    if (!(await this.store.deleteUser(userId))) throw noUser();
  }

  /** Returns the code for the link. Without an email, anyone who has the link can use it. */
  async addInvite(input: unknown): Promise<string> {
    const sent = (input as { email?: unknown } | null)?.email;
    const email = sent === undefined ? undefined : checkEmail(sent);
    if (email !== undefined && (await this.store.findAccount(email))) throw refuse(409, 'There already is an account with this email.');
    const code = randomBytes(16).toString('base64url');
    await this.store.addInvite(code, email, this.now() + INVITE_DAYS * DAY_MS);
    return code;
  }

  async removeInvite(code: string, removed: boolean): Promise<void> {
    if (!INVITE_CODE.test(code) || !(await this.store.setInviteRemoved(code, removed))) throw refuse(404, 'This invite was used, or is older than 7 days.');
  }

  async signIn(input: unknown): Promise<Session & { token: string }> {
    const { email, password } = checkSignIn(input);
    const userId = await this.#check(email, password, () => refuse(401, 'The email or the password is wrong.'));
    return this.#start(userId, email);
  }

  /** Who the token belongs to. `renewed` says that it lasts longer from now on. */
  async find(token: string | undefined): Promise<(Session & { renewed: boolean }) | undefined> {
    if (!token) return undefined;
    const now = this.now();
    const since = now - SESSION_DAYS * DAY_MS;
    const session = await this.store.findSession(digest(token), since);
    if (!session) return undefined;
    // Often enough to know when someone last used Love, and not with every request.
    const renewed = session.usedAt < now - HOUR_MS;
    if (renewed) await this.store.keepSession(digest(token), since);
    return { userId: session.userId, email: session.email, admin: session.admin, renewed };
  }

  async signOut(token: string): Promise<void> {
    await this.store.removeSession(digest(token));
  }

  /** Deletes all data of the person who is signed in, and signs them out everywhere. The account stays. */
  async deleteData({ email }: Session, input: unknown): Promise<void> {
    const { password, seq } = (input ?? {}) as Record<string, unknown>;
    if (typeof password !== 'string' || password.length > LONGEST_PASSWORD) throw new BadRequest('Enter your password.');
    if (seq !== undefined && !(Number.isSafeInteger(seq) && (seq as number) >= 0)) throw new BadRequest('seq must be a whole number');
    // Not 401, which would mean that the session ended.
    const userId = await this.#check(email, password, () => refuse(403, 'The password is wrong.'));
    if (!(await this.store.deleteData(userId, seq as number | undefined))) {
      throw refuse(409, 'Another device just sent something that isn’t here yet. Try again.');
    }
  }

  /** Sets a new password and signs out everywhere. For the person who runs the server. */
  async resetPassword(email: string, password: string): Promise<void> {
    const wrong = passwordProblem(password);
    if (wrong) throw new Error(wrong);
    const account = await this.store.findAccount(normalize(email));
    if (!account || !(await this.store.setPassword(account.id, await hash(password)))) throw new Error(`There is no account with the email ${email}.`);
  }

  /** Returns whose password it is, or fails with `wrong`. One at a time, so that many tries at once can't get past the limit. */
  #check(email: string, password: string, wrong: () => Error): Promise<string> {
    return this.#oneAtATime(async () => {
      const account = await this.store.findAccount(email);
      // A new password starts the count again.
      const key = `${email} ${account?.password}`;
      this.#refuseTooMany(key);
      // Without an account it takes as long, so the time doesn't tell which emails have one.
      const right = await matches(password, account?.password ?? (await NOBODY));
      if (account && right) {
        this.#wrong.delete(key);
        return account.id;
      }
      this.#wrong.set(key, { until: this.now() + WRONG_WITHIN_MS, ...this.#wrong.get(key), count: (this.#wrong.get(key)?.count ?? 0) + 1 });
      throw wrong();
    });
  }

  async #start(userId: string, email: string): Promise<Session & { token: string }> {
    const token = randomBytes(32).toString('base64url');
    await this.store.addSession(userId, digest(token));
    return { userId, email, admin: (await this.find(token))?.admin ?? false, token };
  }

  #refuseTooMany(key: string) {
    const now = this.now();
    for (const [other, { until }] of this.#wrong) if (until <= now) this.#wrong.delete(other);
    const { count, until } = this.#wrong.get(key) ?? { count: 0, until: 0 };
    if (count < MOST_WRONG) return;
    const minutes = Math.ceil((until - now) / 60_000);
    throw refuse(429, `Too many wrong passwords. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`);
  }

  async #oneAtATime<T>(work: () => Promise<T>): Promise<T> {
    if (this.#waiting >= MOST_WAITING) throw refuse(503, 'The server is busy. Try again in a moment.');
    this.#waiting++;
    const result = this.#last.then(work);
    this.#last = result.catch(() => undefined);
    return result.finally(() => this.#waiting--);
  }
}

const refuse = (statusCode: number, message: string) => Object.assign(new BadRequest(message), { statusCode });
const badInvite = () => refuse(404, 'This invite no longer works. Ask the person who sent it for a new one.');
const noUser = () => refuse(404, 'This user isn’t here any more.');
const INVITE_CODE = /^[\w-]{22}$/;
const closed = () => refuse(403, 'This server takes no new accounts. Sign in instead.');

function checkSignIn(input: unknown): { email: string; password: string } {
  const { email, password } = (input ?? {}) as Record<string, unknown>;
  const checked = checkEmail(email);
  if (typeof password !== 'string' || password.length > LONGEST_PASSWORD) throw new BadRequest(`Enter a password of at most ${LONGEST_PASSWORD} characters.`);
  return { email: checked, password };
}

function checkNew(input: unknown): { email: string; password: string } {
  const checked = checkSignIn(input);
  const wrong = passwordProblem(checked.password);
  if (wrong) throw new BadRequest(wrong);
  return checked;
}

function checkEmail(email: unknown): string {
  if (typeof email !== 'string' || email.length > LONGEST_EMAIL || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalize(email)) || email.includes('\0')) {
    throw new BadRequest('Enter your whole email, such as me@example.com.');
  }
  return normalize(email);
}

const normalize = (email: string) => email.trim().toLowerCase();

function passwordProblem(password: string): string | undefined {
  if (password.length < SHORTEST_PASSWORD) return `The password needs at least ${SHORTEST_PASSWORD} characters.`;
  if (password.length > LONGEST_PASSWORD) return `The password can have at most ${LONGEST_PASSWORD} characters.`;
}

/** A token is long and random, so a fast hash is enough. */
const digest = (token: string) => createHash('sha256').update(token).digest();

const run = promisify(argon2);

/** In the usual format, with everything that is needed to check it, so that the cost can go up later. */
async function hash(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await run('argon2id', { message: normalized(password), nonce: salt, tagLength: HASH_BYTES, ...COST });
  return `$argon2id$v=19$m=${COST.memory},t=${COST.passes},p=${COST.parallelism}$${plain(salt)}$${plain(key)}`;
}

async function matches(password: string, saved: string): Promise<boolean> {
  const [, , , cost, salt, key] = saved.split('$');
  const [memory, passes, parallelism] = cost!.split(',').map((part) => Number(part.slice(2)));
  const expected = Buffer.from(key!, 'base64');
  const found = await run('argon2id', {
    message: normalized(password), nonce: Buffer.from(salt!, 'base64'), tagLength: expected.length, memory: memory!, passes: passes!, parallelism: parallelism!,
  });
  return timingSafeEqual(found, expected);
}

/** The same letter can be typed as one or two characters, depending on the keyboard. */
const normalized = (password: string) => password.normalize('NFC');
const plain = (bytes: Buffer) => bytes.toString('base64').replace(/=+$/, '');

const NOBODY = hash(randomBytes(16).toString('hex'));
