import type { Secrets } from './apps';

/** `device` is the device's own lock, such as Face ID or the passcode. `either` is its fingerprint or face, or a PIN for Love. */
export type UnlockWith = 'device' | 'either' | 'pin';

export interface LockSettings {
  on: boolean;
  with: UnlockWith;
  /** After this time away from Love, or without using it on a computer. Missing when only starting Love asks. */
  afterMs?: number;
}

export type System = 'iphone' | 'ipad' | 'android' | 'mac' | 'windows' | 'linux';

/** What the device can check at this moment. */
export interface Ways {
  biometrics?: 'face' | 'touch' | 'both';
  /** The passcode of a phone, the password of a Mac, or Windows Hello with everything it has. */
  code: boolean;
}

/** The device's own way to find out if this is its owner. */
export interface Owner {
  system: System;
  look(): Promise<Ways>;
  /** Opens the system's own window. `unavailable` means that it can't ask at all. */
  ask(reason: string, onlyBiometrics: boolean): Promise<'yes' | 'no' | 'unavailable'>;
}

export interface LockParts {
  owner: Owner;
  secret: Secrets;
  now(): number;
  /** Known before the data is open, so that nothing is shown first. */
  saved: { read(): string | null; write(text: string | undefined): void };
}

interface Saved extends LockSettings {
  /** The setup still has to ask about it. */
  toAsk?: boolean;
  /** Wrong PINs in a row. */
  wrong?: number;
  /** No PIN is tried before this. */
  waitUntil?: number;
}

export type Tried = { kind: 'right' } | { kind: 'wrong'; left: number } | { kind: 'wait'; ms: number };

export const PIN_LENGTH = 4;
const PIN = 'love-pin';
const TRIES = 5;
const MINUTE = 60_000;
/** After the fifth wrong PIN, and after each one that follows. */
const WAITS = [MINUTE, 5 * MINUTE, 15 * MINUTE, 60 * MINUTE];

export const onComputer = (system: System) => system === 'mac' || system === 'windows' || system === 'linux';
const defaults = (system: System): LockSettings => ({ on: false, with: 'device', afterMs: onComputer(system) ? 15 * MINUTE : MINUTE });
export const needsPin = (settings: LockSettings) => settings.with !== 'device';

/**
 * Hides the app until the person proves who they are. It doesn't encrypt anything. It belongs to this
 * device and is never synced.
 */
export class AppLock {
  #saved: Saved;
  #listeners = new Set<() => void>();
  #trying = false;
  readonly owner: Owner;

  constructor(private readonly parts: LockParts) {
    this.owner = parts.owner;
    this.#saved = this.#read();
  }

  /** The same object until something changes. */
  get now(): Readonly<Saved> {
    return this.#saved;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  /** The person just said where the data should be, so the lock is the next question. Nothing is left from before. */
  askInSetup() {
    this.#save({ ...defaults(this.owner.system), toAsk: true });
  }

  notNow() {
    this.#save({ ...this.#saved, toAsk: undefined });
  }

  /** Without a new PIN, the one from before stays. A PIN that isn't needed any more is forgotten. */
  async change(settings: LockSettings, pin?: string): Promise<void> {
    const pinNeeded = settings.on && needsPin(settings);
    if (pinNeeded && pin !== undefined) await this.parts.secret.write(PIN, pin);
    if (pinNeeded && pin === undefined && !(await this.hasPin())) throw new Error('Choose a PIN first.');
    if (!pinNeeded) await this.parts.secret.remove(PIN);
    const { on, with: way, afterMs } = settings;
    this.#save({ on, with: way, afterMs });
  }

  async hasPin(): Promise<boolean> {
    return (await this.parts.secret.read(PIN)) != null;
  }

  /** How long until another PIN can be tried. */
  waitMs(): number {
    const { waitUntil } = this.#saved;
    // A clock that was set back must not lock anyone out for longer.
    return waitUntil === undefined ? 0 : Math.min(Math.max(0, waitUntil - this.parts.now()), WAITS.at(-1)!);
  }

  async tryPin(pin: string): Promise<Tried> {
    const before = this.waitMs();
    if (before > 0) return { kind: 'wait', ms: before };
    if (this.#trying) return { kind: 'wait', ms: 0 };
    this.#trying = true;
    try {
      if ((await this.parts.secret.read(PIN)) === pin) {
        this.forgive();
        return { kind: 'right' };
      }
      const wrong = (this.#saved.wrong ?? 0) + 1;
      const ms = wrong < TRIES ? undefined : WAITS[Math.min(wrong - TRIES, WAITS.length - 1)]!;
      // Saved before anything is shown, so that starting Love again gives no more tries.
      this.#save({ ...this.#saved, wrong, waitUntil: ms && this.parts.now() + ms });
      return ms === undefined ? { kind: 'wrong', left: TRIES - wrong } : { kind: 'wait', ms };
    } finally {
      this.#trying = false;
    }
  }

  /** The person proved who they are, so wrong PINs don't count any more. */
  forgive() {
    if (this.#saved.wrong !== undefined || this.#saved.waitUntil !== undefined) this.#save({ ...this.#saved, wrong: undefined, waitUntil: undefined });
  }

  /** With all the data of this device. */
  async forget(): Promise<void> {
    await this.parts.secret.remove(PIN);
    this.parts.saved.write(undefined);
    this.#show(defaults(this.owner.system));
  }

  #read(): Saved {
    const all = defaults(this.owner.system);
    try {
      const saved = JSON.parse(this.parts.saved.read() ?? 'null') as Saved | null;
      // Every time is saved, and a missing one means "only when Love starts".
      return saved ? { ...all, afterMs: undefined, ...saved } : all;
    } catch {
      return all;
    }
  }

  #save(saved: Saved) {
    this.parts.saved.write(JSON.stringify(saved));
    this.#show(saved);
  }

  #show(saved: Saved) {
    this.#saved = saved;
    for (const listener of this.#listeners) listener();
  }
}

/** Whether to ask again. A clock that went back could hide any time, so that asks too. */
export function isOver(since: number, now: number, afterMs: number | undefined): boolean {
  return afterMs !== undefined && (now < since || now - since >= afterMs);
}
