import type { Rate } from './rates';

/** Something went wrong with an outside service. The message is for the person, and says what to do. */
export class ServiceError extends Error {}

/** What the person enters to connect, such as a key and its secret. */
export type Keys = Record<string, string>;

export interface Tools {
  /** Sends one request. Only this, because it also counts them. */
  send(url: string, headers: Record<string, string>): Promise<Response>;
  /** Today's rate to Czech koruna. Undefined when there is none now, which must not stop a refresh. */
  rate(currency: string): Promise<Rate | undefined>;
  now(): number;
  wait(ms: number): Promise<void>;
}

/**
 * An outside service that Love gets data from, such as Trading 212. It has no storage of its own.
 * `Saved` is what is kept between two refreshes, as JSON, and `Shown` is what the app gets of it.
 */
export interface Service<Saved, Shown> {
  /** As on the screen. */
  name: string;
  /** What has to be entered to connect. */
  keys: readonly string[];
  /** The service allows no more than one refresh in this time. */
  refreshEveryMs: number;
  /** Gets everything new. `before` is missing the first time. */
  refresh(keys: Keys, before: Saved | undefined, tools: Tools): Promise<Saved>;
  show(saved: Saved): Shown;
}
