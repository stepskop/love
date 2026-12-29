import type { Api } from '@love/api-client';
import { Connections, servicesAt, type Connected, type Keys, type SavedConnection, type ServiceId, type Shelf } from '@love/connections';

import type { LocalStore } from './local';
import { answer, isNetworkError, problemWith, ServerError, timeout } from './request';

/** The outside services that Love gets data from, as the app shows them. */
export interface AppsNow {
  connections: Connected[];
  /** Why nothing can be connected here, and what to do about it. */
  cannotConnect?: string;
}

/** Connected apps, such as Trading 212. Everything answers with what is there afterwards. */
export interface ConnectedApps {
  /** Who keeps the keys and asks the services. */
  keptOn: 'server' | 'device';
  /** Asks no service. */
  list(): Promise<AppsNow>;
  connect(service: ServiceId, keys: Keys): Promise<AppsNow>;
  refresh(service: ServiceId): Promise<AppsNow>;
  disconnect(service: ServiceId): Promise<AppsNow>;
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

  async list(): Promise<AppsNow> {
    try {
      return await this.#ask(async () => answer(await this.api.GET('/api/v1/connections', { signal: timeout() })));
    } catch (error) {
      const last = await this.on.last?.read();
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

  async #ask(request: () => Promise<{ canConnect: boolean; connections: Connected[] }>): Promise<AppsNow> {
    let now: AppsNow;
    try {
      const { canConnect, connections } = await request();
      now = { connections, ...(!canConnect && { cannotConnect: 'This server can’t keep keys safely yet. Whoever runs it has to set KEY_FILE, see its README.' }) };
    } catch (error) {
      if (error instanceof ServerError && error.status === 401) this.on.signedOut?.();
      if (error instanceof ServerError && error.status === 404) throw new Error('This server is from an older version of Love. Update it first.', { cause: error });
      throw new Error(isNetworkError(error) ? 'There is no connection to the server. Try again later.' : problemWith(error), { cause: error });
    }
    await this.on.last?.write(now);
    return now;
  }
}

export interface Secrets {
  read(name: string): Promise<string | null>;
  write(name: string, secret: string): Promise<void>;
  remove(name: string): Promise<void>;
}

const CONNECTIONS = 'apps';
const REQUESTS = 'app_requests';
const secretName = (service: string) => `love-keys-${service}`;

/** Without a server: this device has the keys and asks the services itself. */
export class DeviceApps implements ConnectedApps {
  readonly keptOn = 'device';
  readonly #connections: Connections;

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
      count: async (service, month) => local.remember(REQUESTS, { ...(await requests()), [service]: { month, count: (await counted(service, month)) + 1 } }),
      counted,
    };
    this.#connections = new Connections(servicesAt(), shelf, {
      send: (url, headers) => (send ? send(url, headers) : Promise.reject(new Error('Nothing can be sent'))),
      now,
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    });
  }

  async list(): Promise<AppsNow> {
    return {
      connections: await this.#connections.list(),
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

  /** The keys are outside the database, so they have to be deleted on their own. Also those that nothing uses any more. */
  async deleteKeys(): Promise<void> {
    for (const service of Object.keys(servicesAt())) await this.parts.secret.remove(secretName(service));
  }
}
