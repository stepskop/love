// Runs in the window of the desktop app before the page does, and gives it what a browser can't:
// SQLite, the keychain, files, and requests to any address. The other half is in src-tauri/src.
import { invoke } from '@tauri-apps/api/core';

import type { Desktop } from '../../app/src/data/desktop';
import type { SqlValue } from '../../app/src/data/sql';

interface Answer {
  status: number;
  contentType: string | null;
  body: string;
}

/** Commands fail with a text. The app expects an Error. */
async function run<T>(command: string, input?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, input);
  } catch (error) {
    throw new Error(String(error), { cause: error });
  }
}

/** Like fetch, but sent by the app and not by the page. So no server has to allow the address of the page. */
async function send(request: Request): Promise<Response> {
  const { method, url, signal } = request;
  const body = method === 'GET' || method === 'HEAD' ? null : await request.text();
  signal.throwIfAborted();
  const stopped = new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  const sent = invoke<Answer>('send', { method, url, headers: [...request.headers], body: body || null }).catch((error) => {
    // What fetch throws when there is no connection.
    throw new TypeError(String(error), { cause: error });
  });
  const answer = await Promise.race([sent, stopped]);
  // A Response refuses a body for these.
  const empty = [204, 205, 304].includes(answer.status);
  return new Response(empty ? null : answer.body, { status: answer.status, headers: answer.contentType ? { 'Content-Type': answer.contentType } : {} });
}

const warn = (error: unknown) => console.warn('The window did not answer', error);
const tell = (command: string) => void run(command).catch(warn);

const WITHIN_MS = 15_000;

const onMac = navigator.userAgent.includes('Macintosh');
/** `TITLE_BAR` in the app. */
const TITLE_BAR = 48;
/** What is used with the mouse, and doesn't move the window. */
const USED = 'a, button, input, select, textarea, label, [role=button], [role=link], [tabindex="0"]';

// The browser inside the Mac app doesn't know `app-region`, so this moves the window where the title bar would be.
if (onMac) {
  const inTitleBar = ({ button, clientY, target }: MouseEvent) => button === 0 && clientY < TITLE_BAR && !(target instanceof Element && target.closest(USED));
  window.addEventListener('mousedown', (event) => {
    if (!inTitleBar(event)) return;
    event.preventDefault(); // An open form keeps its focus, and no text gets selected.
    if (event.detail === 1) tell('window_drag');
  });
  window.addEventListener('mouseup', (event) => {
    if (event.detail === 2 && inTitleBar(event)) tell('window_maximize');
  });
}

window.loveDesktop = {
  sql: {
    exec: (source) => run('sql_exec', { source }),
    run: (source, values) => run('sql_run', { source, values }),
    all: <Row>(source: string, values: SqlValue[]) => run<Row[]>('sql_all', { source, values }),
  },
  secret: {
    read: (name) => run('secret_read', { name }),
    write: (name, secret) => run('secret_write', { name, secret }),
    remove: (name) => run('secret_remove', { name }),
  },
  files: {
    save: (name, text) => run('file_save', { name, text }),
    pick: async () => (await run<string | null>('file_pick')) ?? undefined,
  },
  paint: (color) => void run('window_paint', { color }).catch((error) => console.warn('The title bar has another color', error)),
  frame: navigator.userAgent.includes('Windows')
    ? {
        minimize: () => tell('window_minimize'),
        maximize: () => tell('window_maximize'),
        close: () => tell('window_close'),
        onMaximized(listener) {
          const look = () => void run<boolean>('window_maximized').then(listener, warn);
          look();
          window.addEventListener('resize', look);
          return () => window.removeEventListener('resize', look);
        },
        // From src-tauri/src/snap.rs.
        onMaximizeHovered(listener) {
          const hear = (event: Event) => listener((event as CustomEvent<boolean>).detail);
          window.addEventListener('love-maximize-hovered', hear);
          return () => window.removeEventListener('love-maximize-hovered', hear);
        },
      }
    : undefined,
  underButtons: onMac,
  send,
  sendOut: (url, headers) => send(new Request(url, { headers, signal: AbortSignal.timeout(WITHIN_MS) })),
} satisfies Desktop;

// Only for the trial.
const later = (ms: number, what: () => void) => setTimeout(() => { try { what(); } catch (error) { console.warn(error); } }, ms);
const named = (name: string) => [...document.querySelectorAll<HTMLElement>('button, [role=button], a')].find((one) => (one.getAttribute('aria-label') ?? one.textContent ?? '').startsWith(name));
window.addEventListener('load', () => {
  later(5000, () => named('Only on this device')?.click());
  later(9000, () => named('Settings')?.click());
  later(13000, () => document.querySelectorAll('[data-testid=under-nav]').forEach((one) => one.scrollTo(0, 300)));
});
