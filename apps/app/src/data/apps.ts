import type { Api } from '@love/api-client';
import { Connections, Returns, servicesAt, type Connected, type FoundInstrument, type Keys, type ReturnList, type SavedConnection, type SavedReturn, type ServiceId, type Shelf } from '@love/connections';

import type { LocalStore } from './local';
import { answer, isNetworkError, problemWith, ServerError, timeout } from './request';

/** The outside services that Love gets data from, as the app shows them. */
export interface AppsNow {
  connections: Connected[];
  /** The 5-year returns of instruments. Missing on a server with an older version. */
  returns?: ReturnList;
  /** Why nothing can be connected here, and what to do about it. */
  cannotConnect?: string;
}

/** Connected apps, such as Trading 212. Everything answers with what is there afterwards. */
export interface ConnectedApps {
  /** Who keeps the keys and asks the services. */
  keptOn: 'server' | 'device';
  /** The last answer, if this device keeps one. Much faster than asking a server, and it can be old. */
  last?(): Promise<AppsNow | undefined>;
  /** Asks no service. */
  list(): Promise<AppsNow>;
  connect(service: ServiceId, keys: Keys): Promise<AppsNow>;
  refresh(service: ServiceId): Promise<AppsNow>;
  disconnect(service: ServiceId): Promise<AppsNow>;
  /** Asks Yahoo Finance for the returns that are missing or old. One that it doesn't get stays old. */
  updateReturns(currency: string, symbols: string[]): Promise<AppsNow>;
  /** Asks Yahoo Finance, by name, ticker or ISIN. */
  search(text: string): Promise<FoundInstrument[]>;
}

/** The first refresh can read years of history, and Trading 212 makes it wait in between. */
const REFRESHED_WITHIN_MS = 3 * 60_000;

/** The server has the keys and asks the services. */
export class ServerApps implements ConnectedApps {
  readonly keptOn = 'server';

  constructor(
    private readonly api: Api,
    private readonly on: {
      /** The server doesn't know any more who this is. */
      signedOut?(): void;
      /** Keeps the last answer, for when there is no connection. Not in a browser. */
      last?: { read(): Promise<AppsNow | undefined>; write(now: AppsNow): Promise<void> };
    } = {},
  ) {}

  async last(): Promise<AppsNow | undefined> {
    return this.on.last?.read();
  }

  async list(): Promise<AppsNow> {
    try {
      return await this.#ask(async () => answer(await this.api.GET('/api/v1/connections', { signal: timeout() })));
    } catch (error) {
      const last = await this.last();
      if (last) return last;
      throw error;
    }
  }

  connect(service: ServiceId, keys: Keys): Promise<AppsNow> {
    const request = { params: { path: { service } }, body: { keys }, signal: timeout(REFRESHED_WITHIN_MS) };
    return this.#ask(async () => answer(await this.api.PUT('/api/v1/connections/{service}', request)));
  }

  refresh(service: ServiceId): Promise<AppsNow> {
    const request = { params: { path: { service } }, signal: timeout(REFRESHED_WITHIN_MS) };
    return this.#ask(async () => answer(await this.api.POST('/api/v1/connections/{service}/refresh', request)));
  }

  disconnect(service: ServiceId): Promise<AppsNow> {
    return this.#ask(async () => answer(await this.api.DELETE('/api/v1/connections/{service}', { params: { path: { service } }, signal: timeout() })));
  }

  updateReturns(currency: string, symbols: string[]): Promise<AppsNow> {
    return this.#ask(async () => answer(await this.api.POST('/api/v1/returns', { body: { currency, symbols }, signal: timeout(REFRESHED_WITHIN_MS) })));
  }

  search(text: string): Promise<FoundInstrument[]> {
    return this.#explained(async () => answer(await this.api.GET('/api/v1/instruments', { params: { query: { search: text } }, signal: timeout() })).found);
  }

  async #ask(request: () => Promise<{ canConnect: boolean; connections: Connected[]; returns?: ReturnList }>): Promise<AppsNow> {
    const { canConnect, connections, returns } = await this.#explained(request);
    const now = { connections, returns, ...(!canConnect && { cannotConnect: 'This server can’t keep keys safely yet. Whoever runs it has to set KEY_FILE, see its README.' }) };
    await this.on.last?.write(now);
    return now;
  }

  async #explained<T>(request: () => Promise<T>): Promise<T> {
    try {
      return await request();
    } catch (error) {
      if (error instanceof ServerError && error.status === 401) this.on.signedOut?.();
      if (error instanceof ServerError && error.status === 404) throw new Error('This server is from an older version of Love. Update it first.', { cause: error });
      throw new Error(isNetworkError(error) ? 'There is no connection to the server. Try again later.' : problemWith(error), { cause: error });
    }
  }
}

export interface Secrets {
  read(name: string): Promise<string | null>;
  write(name: string, secret: string): Promise<void>;
  remove(name: string): Promise<void>;
}

const CONNECTIONS = 'apps';
const REQUESTS = 'app_requests';
const RETURNS = 'instrument_returns';
const secretName = (service: string) => `love-keys-${service}`;

/** Without a server: this device has the keys and asks the services itself. */
export class DeviceApps implements ConnectedApps {
  readonly keptOn = 'device';
  readonly #connections: Connections;
  readonly #returns: Returns;

  constructor(
    private readonly parts: { local: LocalStore; secret: Secrets; now(): number },
    /** Browsers aren't allowed to ask Trading 212, so the desktop app has to bring its own way. */
    private readonly send?: (url: string, headers: Record<string, string>) => Promise<Response>,
  ) {
    const { local, secret, now } = parts;
    const all = async () => (await local.remembered<Record<string, SavedConnection>>(CONNECTIONS)) ?? {};
    // By service, only for the current month.
    const requests = async () => (await local.remembered<Record<string, { month: string; count: number }>>(REQUESTS)) ?? {};
    const counted = async (service: string, month: string) => {
      const last = (await requests())[service];
      return last?.month === month ? last.count : 0;
    };
    let counting: Promise<unknown> = Promise.resolve();
    /** One at a time, because Trading 212 and Yahoo Finance can be asked together. */
    const count = (service: string, month: string): Promise<void> => {
      const work = counting.then(async () => local.remember(REQUESTS, { ...(await requests()), [service]: { month, count: (await counted(service, month)) + 1 } }));
      counting = work.catch(() => undefined);
      return work;
    };
    const shelf: Shelf = {
      all: async () => Object.entries(await all()).map(([service, connection]) => ({ service, ...connection })),
      keys: async (service) => JSON.parse((await secret.read(secretName(service))) ?? 'null') ?? undefined,
      write: async (service, connection, keys) => {
        // Read first: it fails when everything was deleted meanwhile, and then the keys must not be saved.
        const others = await all();
        if (keys) await secret.write(secretName(service), JSON.stringify(keys));
        await local.remember(CONNECTIONS, { ...others, [service]: connection });
      },
      remove: async (service) => {
        await secret.remove(secretName(service));
        const { [service]: _, ...others } = await all();
        await local.remember(CONNECTIONS, others);
      },
      count,
      counted,
    };
    const outside = {
      send: (url: string, headers: Record<string, string>) => (send ? send(url, headers) : Promise.reject(new Error('Nothing can be sent'))),
      now,
      wait: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    };
    this.#connections = new Connections(servicesAt(), shelf, outside);
    this.#returns = new Returns({ read: async () => (await local.remembered<SavedReturn[]>(RETURNS)) ?? [], write: (returns) => local.remember(RETURNS, returns), count, counted }, outside);
  }

  async list(): Promise<AppsNow> {
    return {
      connections: await this.#connections.list(),
      returns: await this.#returns.list(),
      ...(!this.send && { cannotConnect: 'Connect Love to your server first. On a computer, only the server can ask Trading 212.' }),
    };
  }

  async connect(service: ServiceId, keys: Keys): Promise<AppsNow> {
    await this.#connections.connect(service, keys);
    return this.list();
  }

  async refresh(service: ServiceId): Promise<AppsNow> {
    await this.#connections.refresh(service);
    return this.list();
  }

  async disconnect(service: ServiceId): Promise<AppsNow> {
    await this.#connections.disconnect(service);
    return this.list();
  }

  async updateReturns(currency: string, symbols: string[]): Promise<AppsNow> {
    await this.#returns.update(currency, symbols);
    return this.list();
  }

  search(text: string): Promise<FoundInstrument[]> {
    return this.#returns.search(text);
  }

  /** The keys are outside the database, so they have to be deleted on their own. Also those that nothing uses any more. */
  async deleteKeys(): Promise<void> {
    for (const service of Object.keys(servicesAt())) await this.parts.secret.remove(secretName(service));
  }
}
