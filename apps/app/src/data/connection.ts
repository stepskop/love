import type { ConnectedApps } from './apps';
import type { FirstSync } from './local';
import type { AppLock } from './lock';
import type { People } from './people';
import type { Store } from './store';

export interface SignIn {
  email: string;
  password: string;
  /** The code of an invite, for a new account. */
  invite?: string;
}

/** Whether a server takes new accounts. `first` means that it has none yet. */
export type SignUp = 'first' | 'anyone' | 'nobody';

/** What can be shown now: the data, or first a question. */
export type Opened =
  | {
      kind: 'ready';
      store: Store;
      apps: ConnectedApps;
      /** Only for the admin of the server, in a browser. */
      people?: People;
      /** Changes when the data is someone else's, and then nothing on the screen stays. */
      whose: string;
      email?: string;
      /** Only on phones and the desktop, when they sync. */
      server?: string;
    }
  /** Only in a browser. */
  | {
      kind: 'signIn';
      signUp: SignUp;
      /** The person just deleted their data on the server. */
      deleted?: boolean;
      /** What was open when the server stopped knowing who this is. It stays under the sign-in, so that nothing typed is lost. */
      before?: { store: Store; apps: ConnectedApps; people?: People; email: string };
    }
  /** Only on phones and the desktop: nobody chose yet where the data should be. */
  | {
      kind: 'start';
      /** The data was just deleted: all of it on a device without a server, only what was here, or here and on the server. */
      deleted?: 'everything' | 'here' | 'both';
    };

/** Where the data comes from. connect.ts and connect.web.ts make one. */
export type Connection = BrowserConnection | DeviceConnection;

interface AnyConnection {
  /** Opens the data. Fails with a message for the person when that can't be done now. */
  open(): Promise<void>;
  /** Lets the person keep a file with everything. */
  saveBackup(): Promise<void>;
  /** Lets the person choose a backup. Nothing is replaced yet. */
  pickBackup(): Promise<Backup | undefined>;
}

/** The page and the data are from the same server. */
export interface BrowserConnection extends AnyConnection {
  on: 'browser';
  /** Fails with the reason, such as a wrong password. */
  signIn(input: SignIn): Promise<void>;
  createAccount(input: SignIn): Promise<void>;
  /** Who the invite with this code is for. Nothing when it doesn't work any more. */
  invite(code: string): Promise<{ email?: string } | undefined>;
  signOut(): Promise<void>;
  /** Deletes everything in the account and signs out everywhere. The account stays. Fails with what was deleted. */
  deleteOnServer(password: string): Promise<void>;
}

/** When both places have data, and when each was last changed. */
export interface BothHaveData {
  server: number;
  device: number;
}

/** The data is on this device, and maybe on a server too. */
export interface DeviceConnection extends AnyConnection {
  on: 'device';
  /** Missing where the device can't have one. */
  readonly lock?: AppLock;
  /** Fails with the reason if this isn't the password of the account that this device syncs with. */
  prove(password: string): Promise<void>;
  /** Only on this device, for now. */
  startHere(): Promise<void>;
  /** Looks for a Love server at this address. */
  find(server: string): Promise<SignUp>;
  /** Signs in and connects. If both places have data, it returns that, and connects only after `choose`. */
  connect(server: string, input: SignIn, create: boolean): Promise<BothHaveData | undefined>;
  choose(how: FirstSync): Promise<void>;
  /** Instead of `choose`. */
  cancel(): void;
  /** The data stays on both sides. */
  disconnect(): Promise<void>;
  /** How many changes the server doesn't have yet. */
  unsent(): Promise<number>;
  /** Deletes everything on this device, also the keys of connected apps, and starts from the beginning. The server keeps its copy. */
  deleteData(): Promise<void>;
  /**
   * Deletes everything in the account and signs out everywhere. The account stays. The device keeps its
   * copy, or that is deleted too. Fails with what was deleted.
   */
  deleteOnServer(password: string, alsoHere: boolean): Promise<void>;
  /** The one from before the first sync. */
  savedBackup(): Promise<Backup | undefined>;
}

export interface Backup {
  /** When it was made. */
  savedAt: number;
  /** Replaces everything, on this device and on the server. */
  restore(): Promise<void>;
}
