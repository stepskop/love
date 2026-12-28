import type { Listener } from './connect';
import { openStore } from './open';
import type { OwnStore, Store } from './store';

/**
 * Only one tab can have the database open: the browser gives its files to one tab at a time, and
 * expo-sqlite keeps them until that tab closes. So one tab is the owner, chosen by a lock that the
 * browser hands to the next tab when the owner closes. The other tabs send it their requests.
 */

type Method = keyof Store;
type Message =
  | { type: 'request'; id: string; method: Method; args: unknown[] }
  | { type: 'answer'; id: string; result?: unknown; error?: string }
  | { type: 'owner-ready' }
  | { type: 'changed' };

interface Request {
  method: Method;
  args: unknown[];
  resolve(result: unknown): void;
  reject(error: Error): void;
}

const NAME = 'love-store';
const ANSWER_WITHIN_MS = 5_000;
const OPEN_ATTEMPTS = 20;

export async function connect(listener: Listener): Promise<Store> {
  if (!window.isSecureContext) {
    throw new Error('This address can’t store data in the browser. Open Love with https:// or on localhost.');
  }
  if (!navigator.locks || !navigator.storage?.getDirectory) {
    throw new Error('This browser can’t store data. Update it, or use another one.');
  }
  // Asks the browser not to delete the data when it needs space. It may say no.
  void navigator.storage.persist?.();

  const channel = new BroadcastChannel(NAME);
  const post = (message: Message) => channel.postMessage(message);
  /** Requests that have no answer yet. The next owner gets them again if this one closes. */
  const open = new Map<string, Request>();
  let store: OwnStore | undefined;

  // A request may be sent twice, to two owners. Its id also names the save, so it is saved once.
  const run = (id: string, method: Method, args: unknown[]): Promise<unknown> =>
    (store![method] as (...args: unknown[]) => Promise<unknown>)(...args, ...(method === 'save' ? [id] : []));

  const settle = (id: string, message: { result?: unknown; error?: string }) => {
    const request = open.get(id);
    if (!request) return;
    open.delete(id);
    listener.onBlocked(false);
    if (message.error === undefined) request.resolve(message.result);
    else request.reject(new Error(message.error));
  };

  const answer = async (id: string, method: Method, args: unknown[]) => {
    try {
      return { result: await run(id, method, args) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  };

  const ask = (id: string, { method, args }: Request) => {
    if (store) void answer(id, method, args).then((message) => settle(id, message));
    else post({ type: 'request', id, method, args });
  };

  channel.onmessage = async ({ data }: MessageEvent<Message>) => {
    if (data.type === 'changed') listener.onChange();
    if (data.type === 'answer') settle(data.id, data);
    if (data.type === 'owner-ready') for (const [id, request] of open) ask(id, request);
    if (data.type === 'request' && store) {
      post({ type: 'answer', id: data.id, ...(await answer(data.id, data.method, data.args)) });
    }
  };

  const becomeOwner = async () => {
    store = await openWhenFree();
    store.subscribe(() => {
      listener.onChange();
      post({ type: 'changed' });
    });
    window.addEventListener('online', () => void store?.sync());
    post({ type: 'owner-ready' });
    for (const [id, request] of open) ask(id, request);
  };

  void navigator.locks.request(NAME, async () => {
    try {
      await becomeOwner();
    } catch (error) {
      // Gives the lock back, so that another tab can try.
      console.error('Could not open the database', error);
      const reason = error instanceof Error ? error.message : String(error);
      const refused = new Error(
        `This browser didn’t let Love store data. If this is a private window, use a normal one. (${reason})`,
      );
      for (const request of open.values()) request.reject(refused);
      open.clear();
      return;
    }
    await new Promise(() => {}); // Keeps the lock until this tab closes.
  });

  const call = <T>(method: Method, ...args: unknown[]): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const id = crypto.randomUUID();
      const request: Request = { method, args, resolve: resolve as (result: unknown) => void, reject };
      open.set(id, request);
      ask(id, request);
      setTimeout(() => {
        if (open.has(id)) listener.onBlocked(true);
      }, ANSWER_WITHIN_MS);
    });

  return {
    list: (kind, options) => call('list', kind, options),
    history: (kind, id) => call('history', kind, id),
    save: (edits) => call('save', edits),
    sync: () => call('sync'),
    status: () => call('status'),
  };
}

/** After a tab closes, the browser can take a moment to free its files. */
async function openWhenFree(): Promise<OwnStore> {
  for (let attempt = 1; ; attempt++) {
    try {
      // The web app and its server share one address.
      return await openStore(window.location.origin);
    } catch (error) {
      if (attempt === OPEN_ATTEMPTS) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
}
