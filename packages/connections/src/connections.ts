import { czechNationalBank, type RateSource } from './rates';
import { ServiceError, type Keys, type Tools } from './service';
import { isServiceId, type ServiceId, type Services, type Shown } from './services';

export interface SavedConnection {
  saved: unknown;
  refreshedAt: number;
  /** How many requests the last refresh needed. */
  lastRequests: number;
}

/** Where the connections of one person are kept: in the server's database, or on a phone without a server. */
export interface Shelf {
  all(): Promise<(SavedConnection & { service: string })[]>;
  /** Fails with a ServiceError when they can't be read any more. */
  keys(service: ServiceId): Promise<Keys | undefined>;
  /** Without `keys`, they stay as they are. */
  write(service: ServiceId, connection: SavedConnection, keys?: Keys): Promise<void>;
  remove(service: ServiceId): Promise<void>;
  /** Counts one request, also to a source of exchange rates. The counts stay after disconnecting, because the services count on too. */
  count(service: string, month: string): Promise<void>;
  counted(service: ServiceId, month: string): Promise<number>;
}

/** What the app shows about a service that is connected. */
export type Connected = {
  [Id in ServiceId]: {
    service: Id;
    refreshedAt: number;
    /** Before this, a refresh changes nothing. */
    refreshAgainAt: number;
    /** All requests in this month, also the failed ones. */
    requests: number;
    lastRequests: number;
    data: Shown[Id];
  };
}[ServiceId];

/**
 * The outside services of one person. The server and a phone without a server use the same code.
 * Nothing here runs by itself: a service is asked only when the person connects it, presses Refresh, or has a screen open that keeps itself fresh.
 */
export class Connections {
  #last: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly services: Services,
    private readonly shelf: Shelf,
    /** Its `send` doesn't count. */
    private readonly outside: Omit<Tools, 'rate'>,
    private readonly rates: RateSource = czechNationalBank(),
  ) {}

  async list(): Promise<Connected[]> {
    const all = await this.shelf.all();
    // One from a newer version stays, and isn't shown.
    const known = all.flatMap((one) => (isServiceId(one.service) ? [{ ...one, service: one.service }] : []));
    return Promise.all(
      known.map(async ({ service, saved, refreshedAt, lastRequests }): Promise<Connected> => {
        const { show, refreshEveryMs } = this.services[service];
        const requests = await this.shelf.counted(service, this.#month());
        return { service, refreshedAt, refreshAgainAt: refreshedAt + refreshEveryMs, requests, lastRequests, data: show(saved) };
      }),
    );
  }

  /** Tries the keys by getting the data, and saves them only if that works. */
  connect(service: ServiceId, input: unknown): Promise<void> {
    return this.#oneAtATime(async () => {
      const keys = this.#check(service, input);
      await this.shelf.write(service, await this.#refresh(service, keys, undefined), keys);
    });
  }

  /** Does nothing right after another refresh, because the service would refuse it. */
  refresh(service: ServiceId): Promise<void> {
    return this.#oneAtATime(async () => {
      const { name, refreshEveryMs } = this.services[service];
      const before = (await this.shelf.all()).find((one) => one.service === service);
      const keys = before && (await this.shelf.keys(service));
      if (!keys) throw new ServiceError(`${name} isn’t connected. Connect it in Settings.`);
      if (this.outside.now() < before.refreshedAt + refreshEveryMs) return;
      await this.shelf.write(service, await this.#refresh(service, keys, before.saved));
    });
  }

  /** Forgets the keys and the data. */
  disconnect(service: ServiceId): Promise<void> {
    return this.#oneAtATime(() => this.shelf.remove(service));
  }

  async #refresh(service: ServiceId, keys: Keys, before: unknown): Promise<SavedConnection> {
    let lastRequests = 0;
    const { name, refresh } = this.services[service];
    const send: Tools['send'] = async (url, headers) => {
      // Counted first, so that one without an answer counts too.
      await this.shelf.count(service, this.#month());
      lastRequests++;
      try {
        return await this.outside.send(url, headers);
      } catch (error) {
        throw new ServiceError(`${name} can’t be reached now. Try again later.`, { cause: error });
      }
    };
    const rate: Tools['rate'] = async (currency) => {
      try {
        return await this.rates.get(currency, async (url, headers) => {
          await this.shelf.count(this.rates.id, this.#month());
          return this.outside.send(url, headers);
        });
      } catch {
        // The last one is still good enough.
        return undefined;
      }
    };
    const saved = await refresh(keys, before, { ...this.outside, send, rate });
    return { saved, refreshedAt: this.outside.now(), lastRequests };
  }

  #check(service: ServiceId, input: unknown): Keys {
    const given = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
    return Object.fromEntries(
      this.services[service].keys.map((key) => {
        const value = given[key];
        const text = typeof value === 'string' ? value.trim() : '';
        // Anything else can't be sent in a header, and is a mistake while copying.
        if (!/^[!-~]{1,500}$/.test(text)) throw new ServiceError('The key isn’t complete. Copy all of it again.');
        return [key, text];
      }),
    );
  }

  /** "2027-01", in UTC, so that it is the same on every device. */
  #month = () => new Date(this.outside.now()).toISOString().slice(0, 7);

  #oneAtATime<T>(work: () => Promise<T>): Promise<T> {
    const result = this.#last.then(work);
    this.#last = result.catch(() => undefined);
    return result;
  }
}
