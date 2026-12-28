import createClient from 'openapi-fetch';

import type { components, paths } from './schema';

export type { components };

export type Change = components['schemas']['Change'];
export type StoredChange = components['schemas']['StoredChange'];
export type AcceptedChange = components['schemas']['AcceptedChange'];
export type State = components['schemas']['State'];
export type Api = ReturnType<typeof createApi>;

/** fetch can be replaced, so that tests can lose the connection at a chosen moment. */
export function createApi(baseUrl: string, fetch?: (request: Request) => Promise<Response>) {
  return createClient<paths>({ baseUrl, fetch });
}
