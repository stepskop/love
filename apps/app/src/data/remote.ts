import type { Api } from '@love/api-client';
import { uuidv7, type Edit, type Kind, type OlderValue, type Stored } from '@love/core';

import type { Device } from './local';
import { answer, isNetworkError, ServerError, timeout } from './request';
import type { Status, Store } from './store';

const NO_CONNECTION = 'There is no connection to the server.';
const TRY_AGAIN_AFTER_MS = 1_000;

/** Reads and saves on the server, and keeps nothing here. For the browser, which is always online. */
export class RemoteStore implements Store {
  #listeners = new Set<() => void>();
  #problem: string | undefined;
  /** The number of the last change that the screen has been told about. */
  #seq: number | undefined;

  constructor(
    private readonly api: Api,
    private readonly device: Device,
  ) {}

  async list<K extends Kind>(kind: K, { deleted = false } = {}): Promise<Stored<K>[]> {
    const { objects } = await this.#ask(async () =>
      answer(await this.api.GET('/api/v1/objects/{kind}', { params: { path: { kind }, query: { deleted } }, signal: timeout() })),
    );
    return objects.map(({ id, fields }) => ({ id, ...fields }) as Stored<K>);
  }

  async history<K extends Kind>(kind: K, id: string): Promise<OlderValue<K>[]> {
    const { values } = await this.#ask(async () =>
      answer(await this.api.GET('/api/v1/objects/{kind}/{id}/history', { params: { path: { kind, id } }, signal: timeout() })),
    );
    return values as OlderValue<K>[];
  }

  async save(edits: Edit[]): Promise<void> {
    const editId = uuidv7(this.device.now(), this.device.randomBytes(10));
    const send = async () => answer(await this.api.POST('/api/v1/edits', { body: { editId, edits }, signal: timeout() }));
    await this.#ask(async () => {
      try {
        return await send();
      } catch (error) {
        if (error instanceof ServerError) throw error;
        // The server may have saved it, with only the answer lost. The editId makes it safe to ask again.
        await new Promise((resolve) => setTimeout(resolve, TRY_AGAIN_AFTER_MS));
        return send();
      }
    });
    // Leaves #seq as it is, because others may have saved something as well. The next sync finds out.
    this.#changed();
  }

  /** Asks whether anything has changed. */
  async sync(): Promise<void> {
    const wasOffline = this.#problem !== undefined;
    try {
      const { seq } = await this.#ask(async () => answer(await this.api.GET('/api/v1/state', { signal: timeout() })));
      if (seq === this.#seq && !wasOffline) return;
      this.#seq = seq;
      this.#changed();
    } catch {
      // The status says what is wrong.
    }
  }

  async status(): Promise<Status> {
    return this.#problem === undefined ? { kind: 'online' } : { kind: 'offline', message: this.#problem };
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Runs a request, and remembers whether the server can be reached. */
  async #ask<T>(request: () => Promise<T>): Promise<T> {
    try {
      const result = await request();
      this.#problem = undefined;
      return result;
    } catch (error) {
      // The server works, but doesn't accept this request. That is not about the connection.
      if (error instanceof ServerError && error.status < 500) throw error;
      const before = this.#problem;
      this.#problem = describe(error);
      if (this.#problem !== before) this.#changed();
      throw new Error(`${this.#problem} Try again later.`, { cause: error });
    }
  }

  #changed() {
    for (const listener of this.#listeners) listener();
  }
}

function describe(error: unknown): string {
  if (error instanceof ServerError) return error.message;
  if (isNetworkError(error)) return NO_CONNECTION;
  // Such as a page of a public Wi-Fi sign-in instead of JSON.
  console.error('The answer could not be read', error);
  return 'The server’s answer could not be read.';
}
