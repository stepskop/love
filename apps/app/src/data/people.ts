import type { Api, components } from '@love/api-client';

import { answer, isNetworkError, problemWith, ServerError, timeout } from './request';

export type PeopleNow = components['schemas']['People'];
export type User = PeopleNow['users'][number];
export type Invite = PeopleNow['invites'][number];

/** Everyone on this server, for its admin and only in a browser. Everything answers with what is there afterwards, and fails with a message for the person. */
export class People {
  constructor(
    private readonly api: Api,
    /** The server doesn't know any more who this is. */
    private readonly signedOut: () => void,
  ) {}

  list(): Promise<PeopleNow> {
    return this.#ask(async () => answer(await this.api.GET('/api/v1/admin', { signal: timeout() })));
  }

  addUser(email: string, password: string): Promise<PeopleNow> {
    return this.#ask(async () => answer(await this.api.POST('/api/v1/admin/users', { body: { email, password }, signal: timeout() })));
  }

  changePassword(id: string, password: string): Promise<PeopleNow> {
    return this.#ask(async () => answer(await this.api.PUT('/api/v1/admin/users/{id}/password', { params: { path: { id } }, body: { password }, signal: timeout() })));
  }

  deleteUser(id: string): Promise<PeopleNow> {
    return this.#ask(async () => answer(await this.api.DELETE('/api/v1/admin/users/{id}', { params: { path: { id } }, signal: timeout() })));
  }

  /** Without an email, anyone who has the link can use it. */
  addInvite(email: string | undefined): Promise<PeopleNow> {
    return this.#ask(async () => answer(await this.api.POST('/api/v1/admin/invites', { body: { email }, signal: timeout() })));
  }

  removeInvite(code: string): Promise<PeopleNow> {
    return this.#ask(async () => answer(await this.api.DELETE('/api/v1/admin/invites/{code}', { params: { path: { code } }, signal: timeout() })));
  }

  bringBackInvite(code: string): Promise<PeopleNow> {
    return this.#ask(async () => answer(await this.api.PUT('/api/v1/admin/invites/{code}', { params: { path: { code } }, signal: timeout() })));
  }

  async #ask(request: () => Promise<PeopleNow>): Promise<PeopleNow> {
    try {
      return await request();
    } catch (error) {
      if (error instanceof ServerError && error.status === 401) this.signedOut();
      throw new Error(isNetworkError(error) ? 'There is no connection to the server. Try again later.' : problemWith(error), { cause: error });
    }
  }
}
