import type { Api } from '@love/api-client';
import type { Edit, Kind } from '@love/core';

import type { LocalStore } from './local';
import type { OwnStore, Status } from './store';

const ANSWER_WITHIN_MS = 15_000;

/**
 * A LocalStore that also syncs. It never writes to both sides at once: a save goes to the device,
 * where it waits in a queue, and is sent to the server when there is a connection.
 */
export class SyncedStore implements OwnStore {
  #syncing: Promise<void> | undefined;
  #again = false;
  #outcome: 'none' | 'ok' | 'unreachable' | { message: string } = 'none';
  #listeners = new Set<() => void>();

  constructor(
    private readonly local: LocalStore,
    private readonly api: Api,
  ) {
    local.subscribe(() => this.#changed());
  }

  list<K extends Kind>(kind: K, options?: { deleted?: boolean }) {
    return this.local.list(kind, options);
  }

  history<K extends Kind>(kind: K, id: string) {
    return this.local.history(kind, id);
  }

  async save(edits: Edit[], editId?: string): Promise<void> {
    await this.local.save(edits, editId);
    void this.sync();
  }

  async status(): Promise<Status> {
    const count = await this.local.countWaiting();
    if (typeof this.#outcome === 'object') return { kind: 'failed', message: this.#outcome.message };
    if (count > 0) return { kind: 'waiting', count };
    return { kind: this.#outcome === 'ok' ? 'synced' : 'saved' };
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Sends what is waiting, then fetches what is new. */
  sync(): Promise<void> {
    if (this.#syncing) {
      // Something may have been saved after the running sync read the queue.
      this.#again = true;
      return this.#syncing;
    }
    this.#syncing = (async () => {
      do {
        this.#again = false;
        await this.#syncOnce();
      } while (this.#again && this.#outcome === 'ok');
      this.#syncing = undefined;
    })();
    return this.#syncing;
  }

  async #syncOnce(): Promise<void> {
    const before = JSON.stringify(this.#outcome);
    try {
      while (await this.#send());
      while (await this.#fetch());
      this.#outcome = 'ok';
    } catch (error) {
      if (error instanceof ServerError) this.#outcome = { message: error.message };
      else if (isNetworkError(error)) this.#outcome = 'unreachable';
      else {
        // Such as a page of a public Wi-Fi sign-in instead of JSON, or the database refusing a write.
        console.error('Sync stopped', error);
        this.#outcome = { message: 'The answer could not be read or saved' };
      }
    }
    if (JSON.stringify(this.#outcome) !== before) this.#changed();
  }

  /** Sends one batch. Returns false when nothing was waiting. */
  async #send(): Promise<boolean> {
    const changes = await this.local.waiting();
    if (changes.length === 0) return false;
    const accepted = answer(await this.api.POST('/api/v1/changes', { body: { changes }, signal: timeout() })).changes;
    if (accepted.length !== changes.length) throw new ServerError('The server did not answer for every change');
    await this.local.markSent(changes, accepted);
    return true;
  }

  /** Fetches one page. Returns whether there are more. */
  async #fetch(): Promise<boolean> {
    const query = { after: await this.local.lastSeq() };
    const { changes, hasMore } = answer(await this.api.GET('/api/v1/changes', { params: { query }, signal: timeout() }));
    await this.local.receive(changes);
    return hasMore && changes.length > 0;
  }

  #changed() {
    for (const listener of this.#listeners) listener();
  }
}

class ServerError extends Error {}

function answer<T>({ data, error, response }: { data?: T; error?: unknown; response: Response }): T {
  if (data !== undefined) return data;
  const message = (error as { message?: unknown } | undefined)?.message;
  throw new ServerError(typeof message === 'string' ? message : `The server answered with an error (${response.status})`);
}

/** fetch reports a lost connection as a TypeError, and a timeout as an AbortError. */
function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError || (error as Error | undefined)?.name === 'AbortError';
}

/** React Native has no AbortSignal.timeout. */
function timeout(): AbortSignal {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ANSWER_WITHIN_MS);
  // Lets Node stop while this is running. Browsers and phones return a number here.
  (timer as { unref?: () => void }).unref?.();
  return controller.signal;
}
