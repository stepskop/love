import { createApi } from '@love/api-client';
import type { Change } from '@love/core';
import { getRandomBytes } from 'expo-crypto';

import { ServerApps } from './apps';
import { readBackup, toBackup } from './backup';
import type { Connection, Opened, SignIn } from './connection';
import { deleteOnServer } from './delete-data';
import { connectDesktop } from './desktop';
import { pickFile, saveFile } from './files.web';
import { People } from './people';
import { RemoteStore } from './remote';
import { answer, problemWith, ServerError, timeout } from './request';

const LOOK_EVERY_MS = 10_000;
/** The server gets everything in one request. */
const RESTORED_WITHIN_MS = 5 * 60_000;

/**
 * The browser reads and saves on the server that the page came from. The session is in a cookie that
 * scripts can't read. `show` gets what to show, now and after every change. Call it once.
 * The desktop app uses the same page, but keeps the data on the computer.
 */
export async function connect(show: (opened: Opened) => void): Promise<Connection> {
  if (window.loveDesktop) return connectDesktop(window.loveDesktop, LOOK_EVERY_MS, show);
  const api = createApi(window.location.origin);
  /** Tells the other tabs that someone signed in or out. */
  const tabs = new BroadcastChannel('love-session');
  let current: { store: RemoteStore; apps: ServerApps; people?: People; email: string } | undefined;
  let signedIn = false;
  let answered = false;
  let opening: Promise<void> | undefined;

  const ready = ({ email, admin }: { email: string; admin: boolean }) => {
    signedIn = answered = true;
    // Another person gets nothing of what the one before had open.
    if (current?.email !== email) {
      const signedOut = () => void open().catch(() => {});
      current = {
        email,
        people: admin ? new People(api, signedOut) : undefined,
        store: new RemoteStore(api, { now: Date.now, randomBytes: getRandomBytes }, signedOut),
        apps: new ServerApps(api, { signedOut }),
      };
    } else current.store.startAgain();
    void current.store.sync();
    show({ kind: 'ready', whose: email, ...current });
  };
  const ask = async (deleted = false) => {
    try {
      ready(answer(await api.GET('/api/v1/session', { signal: timeout() })));
    } catch (error) {
      if (!(error instanceof ServerError) || error.status !== 401) throw error;
      const { signUp } = answer(await api.GET('/api/v1/server', { signal: timeout() }));
      signedIn = false;
      answered = true;
      show({ kind: 'signIn', signUp, before: current, deleted });
    }
  };
  /** Many requests can fail at once when a session ends, and they ask only once. */
  const open = () => (opening ??= explained(() => ask()).finally(() => (opening = undefined)));
  const enter = (request: () => Promise<{ email: string; admin: boolean }>) =>
    explained(async () => {
      const session = await request();
      tabs.postMessage('changed');
      ready(session);
    });

  const look = () => {
    if (document.visibilityState !== 'visible') return;
    if (signedIn) void current?.store.sync();
    // Nothing could be opened yet. Maybe the server is back.
    else if (!answered) void open().catch(() => {});
  };
  setInterval(look, LOOK_EVERY_MS);
  document.addEventListener('visibilitychange', look);
  window.addEventListener('online', look);
  tabs.onmessage = () => void open().catch(() => {});

  return {
    on: 'browser',
    open,
    signIn: (body: SignIn) => enter(async () => answer(await api.POST('/api/v1/session', { body, signal: timeout() }))),
    createAccount: (body: SignIn) => enter(async () => answer(await api.POST('/api/v1/account', { body, signal: timeout() }))),
    invite: async (code) => {
      let found: { email?: string } | undefined;
      await explained(async () => {
        try {
          found = answer(await api.GET('/api/v1/invites/{code}', { params: { path: { code } }, signal: timeout() }));
        } catch (error) {
          if (!(error instanceof ServerError) || error.status !== 404) throw error;
        }
      });
      return found;
    },
    signOut: () =>
      explained(async () => {
        const { error, response } = await api.DELETE('/api/v1/session', { signal: timeout() });
        if (!response.ok && response.status !== 401) answer({ error, response });
        current = undefined;
        tabs.postMessage('changed');
        await ask();
      }),
    deleteOnServer: async (password) => {
      await deleteOnServer(api, password);
      current = undefined;
      tabs.postMessage('changed');
      // Without an answer now, nobody can create an account here until the page is loaded again.
      await ask(true).catch(() => show({ kind: 'signIn', signUp: 'nobody', deleted: true }));
    },
    saveBackup: () =>
      explained(async () => {
        const all: Change[] = [];
        for (let after = 0; ; ) {
          const { changes, hasMore } = answer(await api.GET('/api/v1/changes', { params: { query: { after } }, signal: timeout() }));
          all.push(...changes.map(({ seq, ...change }) => change));
          if (!hasMore || changes.length === 0) break;
          after = changes.at(-1)!.seq;
        }
        const { name, text } = toBackup(all, Date.now());
        saveFile(name, text);
      }),
    pickBackup: async () => {
      const text = await pickFile();
      if (text === undefined) return undefined;
      const { savedAt, changes } = readBackup(text);
      return {
        savedAt,
        restore: () =>
          explained(async () => {
            answer(await api.POST('/api/v1/backup', { body: { changes }, signal: timeout(RESTORED_WITHIN_MS) }));
            await current?.store.sync();
          }),
      };
    },
  };
}

/** Runs it, and fails with a message for the person. */
async function explained(work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    throw new Error(problemWith(error), { cause: error });
  }
}
