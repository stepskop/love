import { createApi, type StoredChange } from '@love/api-client';
import type { Change } from '@love/core';

import { DeviceApps, ServerApps, type AppsNow, type Secrets } from './apps';
import { hasData, lastChanged, readBackup, toBackup } from './backup';
import type { Backup, BothHaveData, DeviceConnection, Opened, SignIn, SignUp } from './connection';
import { deleteOnServer } from './delete-data';
import { whyNotSynced } from './describe';
import type { Account, FirstSync, LocalStore } from './local';
import type { AppLock } from './lock';
import { answer, isNetworkError, problemWith, ServerError, timeout } from './request';
import { SyncedStore } from './synced';

/** What this needs from the phone or the computer, so that tests can run it without one. */
export interface DeviceParts {
  local: LocalStore;
  now(): number;
  /** Keeps the token, and the keys of connected apps, where other apps can't read them. */
  secret: Secrets;
  /** Files that the person saves and chooses. */
  files: { save(name: string, text: string): Promise<void>; pick(): Promise<string | undefined> };
  /** To the Love server. */
  send?(request: Request): Promise<Response>;
  /** To an outside service, such as Trading 212. Missing where only a server can ask them. */
  sendOut?(url: string, headers: Record<string, string>): Promise<Response>;
  lock?: AppLock;
}

const TOKEN = 'love-session';
/** What the server said last about the connected apps. */
const SERVER_APPS = 'server_apps';

interface Pending {
  account: Account;
  token: string;
  changes: StoredChange[];
}

/** Keeps the data on this device, and syncs it with a server if the person wants that. */
export class DeviceData implements DeviceConnection {
  readonly on = 'device';
  #synced: SyncedStore | undefined;
  #ownApps: DeviceApps;
  /** Signed in, but the person still has to say what happens with the data. */
  #pending: Pending | undefined;

  constructor(
    private parts: DeviceParts,
    private readonly show: (opened: Opened) => void,
  ) {
    this.#ownApps = new DeviceApps(parts, parts.sendOut);
  }

  get lock() {
    return this.parts.lock;
  }

  async open(): Promise<void> {
    if (await this.parts.local.hasStarted()) return this.#open();
    this.show({ kind: 'start' });
  }

  /** Sends and fetches, if there is a server. */
  look() {
    void this.#synced?.sync();
  }

  async startHere(): Promise<void> {
    await this.parts.local.setStarted();
    this.lock?.askInSetup();
    await this.#open();
  }

  async find(server: string): Promise<SignUp> {
    try {
      const { name, signUp } = answer(await this.#api(server).GET('/api/v1/server', { signal: timeout() }));
      if (name === 'Love') return signUp;
    } catch (error) {
      if (isNetworkError(error)) throw new Error('This server doesn’t answer. Check the address and your connection.', { cause: error });
    }
    throw new Error('There is no Love server at this address.');
  }

  async connect(server: string, input: SignIn, create: boolean): Promise<BothHaveData | undefined> {
    this.cancel();
    const { local } = this.parts;
    const { pending, before } = await explained(async () => {
      const request = { body: { ...input, device: true }, signal: timeout() };
      const open = this.#api(server);
      const { id, email, token } = answer(await (create ? open.POST('/api/v1/account', request) : open.POST('/api/v1/session', request)));
      if (!token) throw new ServerError('This server is from an older version of Love. Update it first.', 400);
      const account = { server, id, email };
      const before = await local.lastAccount();
      return { pending: { account, token, changes: [] as StoredChange[] }, before };
    });
    const { account, token } = pending;
    // The device already has what is there, up to a number that it remembers.
    if (before?.id === account.id && before.server === server) {
      await this.#finish(pending);
      return undefined;
    }
    try {
      pending.changes = await explained(() => this.#fetchAll(server, token));
    } catch (error) {
      this.#signOut(pending);
      throw error;
    }
    const mine = await local.all();
    if (hasData(mine) && hasData(pending.changes)) {
      this.#pending = pending;
      return { server: lastChanged(pending.changes), device: lastChanged(mine) };
    }
    // One side has nothing to lose, so there is nothing to ask.
    await this.#finish(pending, 'combine');
    return undefined;
  }

  async choose(how: FirstSync): Promise<void> {
    const pending = this.#pending;
    if (!pending) throw new Error('Sign in again.');
    await this.#finish(pending, how);
    this.#pending = undefined;
  }

  async prove(password: string): Promise<void> {
    const account = await this.parts.local.account();
    if (!account) throw new Error('This device isn’t connected to a server.');
    await explained(async () => {
      const { token } = answer(await this.#api(account.server).POST('/api/v1/session', { body: { email: account.email, password, device: true }, signal: timeout() }));
      // Only the answer matters. The device keeps the session it has.
      if (token) this.#signOut({ account, token });
    });
  }

  cancel() {
    if (this.#pending) this.#signOut(this.#pending);
    this.#pending = undefined;
  }

  async disconnect(): Promise<void> {
    const { local, secret } = this.parts;
    const account = await local.account();
    const token = await secret.read(TOKEN);
    await local.disconnect();
    await secret.remove(TOKEN);
    if (account && token) this.#signOut({ account, token });
    await this.#open();
  }

  unsent(): Promise<number> {
    return this.parts.local.countWaiting();
  }

  async deleteData(): Promise<void> {
    await this.#deleteHere((await this.parts.local.account()) ? 'here' : 'everything');
  }

  async deleteOnServer(password: string, alsoHere: boolean): Promise<void> {
    const { local, secret } = this.parts;
    const account = await local.account();
    if (!account) throw new Error('Nothing was deleted. This device isn’t connected to a server.');
    let seq: number | undefined;
    if (!alsoHere) {
      // This becomes the only copy, so it has to have everything.
      await this.#synced?.sync();
      const status = await this.#synced?.status();
      if (status?.kind !== 'synced') throw new Error(`Nothing was deleted. ${whyNotSynced(status ?? { kind: 'saved' })}`);
      seq = await local.lastSeq();
    }
    await deleteOnServer(this.#api(account.server, (await secret.read(TOKEN)) ?? ''), password, seq);
    // The session is gone with the data.
    await local.disconnect();
    await secret.remove(TOKEN).catch((error) => console.error('The old session is still saved', error));
    if (!alsoHere) return this.#open();
    try {
      await this.#deleteHere('both');
    } catch (error) {
      throw new Error(`Your data is deleted from the server, but not from this device. ${problemOf(error)}`, { cause: error });
    }
  }

  async #deleteHere(deleted: 'everything' | 'here' | 'both'): Promise<void> {
    this.cancel();
    const { local, secret } = this.parts;
    const account = await local.account();
    const token = await secret.read(TOKEN);
    this.#synced?.stop();
    try {
      // The secrets go first. If this is interrupted, the data is still there and it can be done again.
      await this.#ownApps.deleteKeys();
      await secret.remove(TOKEN);
      this.parts = { ...this.parts, local: await local.deleteEverything() };
    } catch (error) {
      await this.#open();
      throw error;
    }
    await this.lock?.forget().catch((error) => console.error('The old PIN is still saved', error));
    this.#synced = undefined;
    this.#ownApps = new DeviceApps(this.parts, this.parts.sendOut);
    if (account && token) this.#signOut({ account, token });
    this.show({ kind: 'start', deleted });
  }

  async saveBackup(): Promise<void> {
    const { name, text } = toBackup(await this.parts.local.all(), this.parts.now());
    await this.parts.files.save(name, text);
  }

  async pickBackup(): Promise<Backup | undefined> {
    const text = await this.parts.files.pick();
    return text === undefined ? undefined : this.#backup(readBackup(text));
  }

  async savedBackup(): Promise<Backup | undefined> {
    const saved = await this.parts.local.savedBackup();
    return saved && this.#backup(saved);
  }

  #backup({ savedAt, changes }: { savedAt: number; changes: Change[] }): Backup {
    return {
      savedAt,
      restore: async () => {
        await this.parts.local.restore(changes);
        this.look();
      },
    };
  }

  async #open(): Promise<void> {
    const { local, secret } = this.parts;
    const account = await local.account();
    // Nothing sends with the old token any more.
    this.#synced?.stop();
    this.#synced = undefined;
    let apps: ServerApps | undefined;
    if (account) {
      const api = this.#api(account.server, (await secret.read(TOKEN)) ?? '');
      this.#synced = new SyncedStore(local, api);
      const whose = `${account.server} ${account.id}`;
      const last = {
        read: async () => {
          const known = await local.remembered<{ whose: string; now: AppsNow }>(SERVER_APPS);
          return known?.whose === whose ? known.now : undefined;
        },
        write: (now: AppsNow) => local.remember(SERVER_APPS, { whose, now }),
      };
      apps = new ServerApps(api, { last });
      void this.#synced.sync();
    }
    this.show({ kind: 'ready', store: this.#synced ?? local, apps: apps ?? this.#ownApps, whose: 'device', email: account?.email, server: account?.server });
  }

  async #finish({ account, token, changes }: Pending, how?: FirstSync): Promise<void> {
    // A running sync must not mix the numbers of two servers.
    this.#synced?.stop();
    const first = !(await this.parts.local.hasStarted());
    try {
      await this.parts.local.connect(account, how && { how, changes });
      await this.parts.secret.write(TOKEN, token);
      if (first) this.lock?.askInSetup();
    } finally {
      await this.#open();
    }
  }

  async #fetchAll(server: string, token: string): Promise<StoredChange[]> {
    const api = this.#api(server, token);
    const all: StoredChange[] = [];
    for (;;) {
      const query = { after: all.at(-1)?.seq ?? 0 };
      const { changes, hasMore } = answer(await api.GET('/api/v1/changes', { params: { query }, signal: timeout() }));
      all.push(...changes);
      if (!hasMore || changes.length === 0) return all;
    }
  }

  /** Doesn't wait and doesn't fail: without a connection the session ends by itself later. */
  #signOut({ account, token }: Pick<Pending, 'account' | 'token'>) {
    void this.#api(account.server, token).DELETE('/api/v1/session', { signal: timeout() }).catch(() => {});
  }

  #api(server: string, token?: string) {
    const send = this.parts.send ?? fetch;
    return createApi(server, (request) => {
      if (token !== undefined) request.headers.set('Authorization', `Bearer ${token}`);
      return send(request);
    });
  }
}

const problemOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function explained<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw new Error(problemWith(error), { cause: error });
  }
}
