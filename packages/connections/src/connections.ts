import { isDate } from '@love/core';

import { czechNationalBank, type RateSource } from './rates';
import { ServiceError, type Keys, type NewInvoice, type Tools } from './service';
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
 * Nothing here runs by itself: a service is asked only when the person connects it or presses Refresh.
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
        // TypeScript can't see that the data is of the same service.
        return { service, refreshedAt, refreshAgainAt: refreshedAt + refreshEveryMs, requests, lastRequests, data: show(saved) } as Connected;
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

  /** Issues an invoice in Fakturoid. Only when the person confirmed it, and never again by itself. */
  issue(input: unknown): Promise<void> {
    return this.#oneAtATime(async () => {
      const invoice = checkInvoice(input);
      const { name, issue } = this.services.fakturoid;
      const before = (await this.shelf.all()).find((one) => one.service === 'fakturoid');
      const keys = before && (await this.shelf.keys('fakturoid'));
      if (!keys) throw new ServiceError(`${name} isn’t connected. Connect it in Settings.`);
      const { saved, refreshedAt, lastRequests } = before;
      const keep = (next: unknown) => this.shelf.write('fakturoid', { saved: next, refreshedAt, lastRequests });
      await keep(await issue(keys, saved, invoice, this.#tools('fakturoid'), keep));
    });
  }

  /** Forgets the keys and the data. */
  disconnect(service: ServiceId): Promise<void> {
    return this.#oneAtATime(() => this.shelf.remove(service));
  }

  async #refresh(service: ServiceId, keys: Keys, before: unknown): Promise<SavedConnection> {
    let lastRequests = 0;
    const saved = await this.services[service].refresh(keys, before, this.#tools(service, () => lastRequests++));
    return { saved, refreshedAt: this.outside.now(), lastRequests };
  }

  #tools(service: ServiceId, onRequest?: () => void): Tools {
    const { name } = this.services[service];
    const send: Tools['send'] = async (url, headers, body) => {
      // Counted first, so that one without an answer counts too.
      await this.shelf.count(service, this.#month());
      onRequest?.();
      try {
        return await this.outside.send(url, headers, body);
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
    return { ...this.outside, send, rate };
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

const MOST_LINES = 100;
const LONGEST_NAME = 1_000;

/** It comes from the app, but a mistake in it would be in a real document. */
function checkInvoice(input: unknown): NewInvoice {
  const { id, clientId, issuedOn, dueOn, lines } = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const wrong = () => new ServiceError('The invoice isn’t complete. Check its client, dates and items.');
  if (typeof id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) throw wrong();
  if (typeof clientId !== 'string' || !/^\d{1,15}$/.test(clientId)) throw wrong();
  if (!isDate(issuedOn) || !isDate(dueOn)) throw wrong();
  if (dueOn < issuedOn) throw new ServiceError('The invoice can’t be due before it is issued.');
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > MOST_LINES) throw wrong();
  const checked = lines.map((line: unknown) => {
    const { name, minor } = (typeof line === 'object' && line !== null ? line : {}) as Record<string, unknown>;
    if (typeof name !== 'string' || name.trim() === '' || name.length > LONGEST_NAME || !Number.isSafeInteger(minor)) throw wrong();
    return { name: name.trim(), minor: minor as number };
  });
  if (!(checked.reduce((sum, { minor }) => sum + minor, 0) > 0)) throw new ServiceError('The invoice has to be for more than 0 Kč.');
  return { id, clientId, issuedOn, dueOn, lines: checked };
}
