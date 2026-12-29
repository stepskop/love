import { Connections, ServiceError, type RateSource, type Services, type Shelf } from '@love/connections';

import type { Store } from './store';
import type { Vault } from './vault';

/** A service that doesn't answer must not keep a request open for ever. */
const ANSWER_WITHIN_MS = 15_000;

/** The outside services of everyone on this server. */
export class ConnectedServices {
  /** Kept, so that two refreshes of one person wait for each other. */
  readonly #people = new Map<string, Connections>();

  constructor(
    private readonly store: Store,
    private readonly services: Services,
    /** Missing when the server has no KEY_FILE. Then nothing can be connected. */
    private readonly vault: Vault | undefined,
    private readonly rates: RateSource,
  ) {}

  of(userId: string): Connections {
    let one = this.#people.get(userId);
    if (!one) {
      one = new Connections(this.services, this.#shelf(userId), {
        // A redirect could take the key to another address.
        send: (url, headers, body) => fetch(url, { headers, ...(body !== undefined && { method: 'POST', body }), redirect: 'error', signal: AbortSignal.timeout(ANSWER_WITHIN_MS) }),
        now: Date.now,
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      }, this.rates);
      this.#people.set(userId, one);
    }
    return one;
  }

  #shelf(userId: string): Shelf {
    const { store, services, vault } = this;
    const owner = (service: string) => `${userId} ${service}`;
    return {
      all: () => store.connections(userId),
      keys: async (service) => {
        const locked = await store.connectionKeys(userId, service);
        if (!locked) return undefined;
        const keys = vault?.unlock(locked, owner(service));
        if (keys === undefined) throw new ServiceError(`The server can’t read the saved key any more. Disconnect ${services[service].name} in Settings, and connect it again.`);
        return JSON.parse(keys);
      },
      write: (service, connection, keys) => store.keepConnection(userId, service, connection, keys && vault!.lock(JSON.stringify(keys), owner(service))),
      remove: (service) => store.removeConnection(userId, service),
      count: (service, month) => store.countRequest(userId, service, month),
      counted: (service, month) => store.countedRequests(userId, service, month),
    };
  }

  /** Before anything is sent to a service. */
  get canConnect(): boolean {
    return this.vault !== undefined;
  }
}
