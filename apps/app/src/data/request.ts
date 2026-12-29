const ANSWER_WITHIN_MS = 15_000;

/** The server answered, but not with success. */
export class ServerError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** The data in the answer. Throws if there was an error. */
export function answer<T>({ data, error, response }: { data?: T; error?: unknown; response: Response }): T {
  if (data !== undefined) return data;
  const message = (error as { message?: unknown } | undefined)?.message;
  throw new ServerError(
    typeof message === 'string' ? message : `The server answered with an error (${response.status}).`,
    response.status,
  );
}

/** fetch reports a lost connection as a TypeError, and a timeout as an AbortError. */
export function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError || (error as Error | undefined)?.name === 'AbortError';
}

/** What went wrong, for the person. */
export function problemWith(error: unknown): string {
  if (error instanceof ServerError) return error.message;
  if (isNetworkError(error)) return 'There is no connection to the server.';
  // Such as a page of a public Wi-Fi sign-in instead of JSON.
  console.error('The answer could not be read', error);
  return 'The server’s answer could not be read.';
}

/** React Native has no AbortSignal.timeout. */
export function timeout(within = ANSWER_WITHIN_MS): AbortSignal {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), within);
  // Lets Node stop while this is running. Browsers and phones return a number here.
  (timer as { unref?: () => void }).unref?.();
  return controller.signal;
}
