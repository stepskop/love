import { argon2, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

import { BadRequest } from './check';
import type { Store } from './store';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Someone who didn't open Love for this long has to sign in again. */
export const SESSION_DAYS = 90;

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
}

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

  /** Creates an account and signs in. Returns the token of the session. */
  async signUp(input: unknown): Promise<Session & { token: string }> {
    const { email, password } = checkSignIn(input);
    const wrong = passwordProblem(password);
    if (wrong) throw new BadRequest(wrong);
    if ((await this.signUpFor()) === 'nobody') throw closed();
    const added = await this.store.addAccount({ email, password: await this.#oneAtATime(() => hash(password)), onlyFirst: !this.open });
    if (added === 'closed') throw closed();
    if (added === 'taken') throw refuse(409, 'There already is an account with this email. Sign in instead.');
    return this.#start({ userId: added.id, email });
  }

  async signIn(input: unknown): Promise<Session & { token: string }> {
    const { email, password } = checkSignIn(input);
    // One at a time, so that many tries at once can't get past the limit.
    const userId = await this.#oneAtATime(async () => {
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
      throw refuse(401, 'The email or the password is wrong.');
    });
    return this.#start({ userId, email });
  }

  /** Who the token belongs to. `renewed` says that it lasts longer from now on. */
  async find(token: string | undefined): Promise<(Session & { renewed: boolean }) | undefined> {
    if (!token) return undefined;
    const now = this.now();
    const since = now - SESSION_DAYS * DAY_MS;
    const session = await this.store.findSession(digest(token), since);
    if (!session) return undefined;
    const renewed = session.usedAt < now - DAY_MS;
    if (renewed) await this.store.keepSession(digest(token), since);
    return { userId: session.userId, email: session.email, renewed };
  }

  async signOut(token: string): Promise<void> {
    await this.store.removeSession(digest(token));
  }

  /** Sets a new password and signs out everywhere. For the person who runs the server. */
  async resetPassword(email: string, password: string): Promise<void> {
    const wrong = passwordProblem(password);
    if (wrong) throw new Error(wrong);
    if (!(await this.store.setPassword(normalize(email), await hash(password)))) throw new Error(`There is no account with the email ${email}.`);
  }

  async #start(session: Session): Promise<Session & { token: string }> {
    const token = randomBytes(32).toString('base64url');
    await this.store.addSession(session.userId, digest(token));
    return { ...session, token };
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
const closed = () => refuse(403, 'This server takes no new accounts. Sign in instead.');

function checkSignIn(input: unknown): { email: string; password: string } {
  const { email, password } = (input ?? {}) as Record<string, unknown>;
  if (typeof email !== 'string' || email.length > LONGEST_EMAIL || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalize(email)) || email.includes('\0')) {
    throw new BadRequest('Enter your whole email, such as me@example.com.');
  }
  if (typeof password !== 'string' || password.length > LONGEST_PASSWORD) throw new BadRequest(`Enter a password of at most ${LONGEST_PASSWORD} characters.`);
  return { email: normalize(email), password };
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
