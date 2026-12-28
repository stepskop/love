import type { Edit, Kind, OlderValue, Stored } from '@love/core';

/**
 * How the app reads and saves its data. Screens use only this, and don't know which one they have:
 *
 * - LocalStore keeps everything on this device.
 * - SyncedStore is a LocalStore that also syncs with a server.
 * - In a browser, connect.web.ts passes the calls to the tab that has the database open.
 */
export interface Store {
  /** The current objects of one kind, oldest first. */
  list<K extends Kind>(kind: K, options?: { deleted?: boolean }): Promise<Stored<K>[]>;
  /** The values of an object that were replaced, newest first. */
  history<K extends Kind>(kind: K, id: string): Promise<OlderValue<K>[]>;
  /**
   * Saves all the edits, or none. Other devices also get them together, never a part of them.
   * Done once everything is on this device. It never waits for the network.
   */
  save(edits: Edit[]): Promise<void>;
  /** Sends and fetches now. Never fails: the result is in the status. */
  sync(): Promise<void>;
  status(): Promise<Status>;
}

/** What the status line shows. */
export type Status =
  /** Everything is on this device, and there is no server, or it can't be reached. */
  | { kind: 'saved' }
  | { kind: 'waiting'; count: number }
  | { kind: 'synced' }
  /** The server answered, but not with success. */
  | { kind: 'failed'; message: string };

/** The store in the place that has the database open. */
export interface OwnStore extends Store {
  /**
   * editId names this save. Saving again with the same one does nothing, so that a save can be
   * repeated when it isn't known whether it worked.
   */
  save(edits: Edit[], editId?: string): Promise<void>;
  /** Calls the listener after the data or the status has changed. */
  subscribe(listener: () => void): () => void;
}
