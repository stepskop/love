import type { Api } from '@love/api-client';

import { answer, isNetworkError, problemWith, ServerError, timeout } from './request';

/**
 * Deletes everything in the account, and signs out everywhere. Fails with a message for the person
 * that says whether something was deleted. `seq` is the last change that this device has, when it
 * keeps its copy: with a newer one on the server, nothing is deleted.
 */
export async function deleteOnServer(api: Api, password: string, seq?: number): Promise<void> {
  try {
    // Asked first, so that being offline can't be taken for an answer that got lost.
    answer(await api.GET('/api/v1/session', { signal: timeout() }));
  } catch (error) {
    throw new Error(nothing(error), { cause: error });
  }
  try {
    const { error, response } = await api.POST('/api/v1/delete-data', { body: { password, seq }, signal: timeout() });
    if (!response.ok) answer({ error, response });
  } catch (error) {
    const lost = isNetworkError(error) || (error instanceof ServerError && error.status >= 500);
    throw new Error(lost ? 'The server didn’t answer, so your data there may already be deleted. Try again.' : nothing(error), { cause: error });
  }
}

const nothing = (error: unknown) =>
  `Nothing was deleted. ${error instanceof ServerError && error.status === 401 ? 'The server signed you out. Close this and sign in again first.' : problemWith(error)}`;
