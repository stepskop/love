import type { Edit, Kind, OlderValue, Stored } from '@love/core';

/**
 * How the app reads and saves its data. Screens use only this, and don't know which one they have:
 *
 * - LocalStore keeps everything on this device.
 * - SyncedStore is a LocalStore that also syncs with a server.
 * - RemoteStore is for the browser. It keeps nothing, and asks the server each time.
 *
 * connect.ts and connect.web.ts choose one.
 */
export interface Store {
  /** The current objects of one kind, oldest first. */
  list<K extends Kind>(kind: K, options?: { deleted?: boolean }): Promise<Stored<K>[]>;
  /** The values of an object that were replaced, newest first. */
  history<K extends Kind>(kind: K, id: string): Promise<OlderValue<K>[]>;
  /**
   * Saves all the edits, or none. Other devices also get them together, never a part of them.
   * On a phone it is done once everything is on the device, and never waits for the network.
   * In the browser it is done once the server has saved everything, so it fails without a connection.
   */
  save(edits: Edit[]): Promise<void>;
  /** Sends and fetches now. Never fails: the result is in the status. */
  sync(): Promise<void>;
  status(): Promise<Status>;
  /** Calls the listener after the data or the status has changed. */
  subscribe(listener: () => void): () => void;
}

/** What the status line shows. */
export type Status =
  /** Everything is on this device, and there is no server, or it can't be reached. */
  | { kind: 'saved' }
  | { kind: 'waiting'; count: number }
  | { kind: 'synced' }
  /** The server doesn't know any more who this is. The data is safe on this device. */
  | { kind: 'signedOut' }
  /** The server answered, but not with success. The data is safe on this device. */
  | { kind: 'failed'; message: string }
  /** Only in the browser: everything is on the server. */
  | { kind: 'online' }
  /** Only in the browser: nothing can be saved until the server answers again. */
  | { kind: 'offline'; message: string };
