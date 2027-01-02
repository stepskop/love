import { DatabaseSync } from 'node:sqlite';

import type { Page } from '@playwright/test';

type Values = (string | number | null)[];

/** Gives the page what the desktop app will give it, so that it keeps its data itself, as on a phone. */
export async function asDevice(page: Page, { windows = false, mac = false } = {}) {
  const db = new DatabaseSync(':memory:');
  const secrets = new Map<string, string>();
  const saved: { name: string; text: string }[] = [];
  /** What the buttons of the window did, on Windows. */
  const pressed: string[] = [];
  let picked: string | undefined;
  await page.exposeFunction('nodeExec', (source: string) => db.exec(source));
  await page.exposeFunction('nodeRun', (source: string, values: Values) => void db.prepare(source).run(...values));
  await page.exposeFunction('nodeAll', (source: string, values: Values) => db.prepare(source).all(...values));
  await page.exposeFunction('nodeSecret', (name: string) => secrets.get(name) ?? null);
  await page.exposeFunction('nodeKeep', (name: string, secret: string) => void secrets.set(name, secret));
  await page.exposeFunction('nodeForget', (name: string) => void secrets.delete(name));
  await page.exposeFunction('nodeSave', (name: string, text: string) => void saved.push({ name, text }));
  await page.exposeFunction('nodePick', () => picked);
  await page.exposeFunction('nodeFrame', (button: string) => void pressed.push(button));
  await page.addInitScript(({ windows, mac }) => {
    const node = window as unknown as Record<string, (...values: unknown[]) => Promise<never>>;
    window.loveDesktop = {
      sql: { exec: (source) => node.nodeExec!(source), run: (source, values) => node.nodeRun!(source, values), all: (source, values) => node.nodeAll!(source, values) },
      secret: { read: (name) => node.nodeSecret!(name), write: (name, secret) => node.nodeKeep!(name, secret), remove: (name) => node.nodeForget!(name) },
      files: { save: (name, text) => node.nodeSave!(name, text), pick: () => node.nodePick!() },
      frame: windows
        ? {
            minimize: () => void node.nodeFrame!('minimize'),
            maximize: () => void node.nodeFrame!('maximize'),
            close: () => void node.nodeFrame!('close'),
            onMaximized: (listener) => (listener(false), () => {}),
            onMaximizeHovered(listener) {
              window.addEventListener('test-hovered', (event) => listener((event as CustomEvent<boolean>).detail));
              return () => {};
            },
          }
        : undefined,
      underButtons: mac,
    };
  }, { windows, mac });
  return { saved, pressed, pick: (text: string) => (picked = text) };
}
