import type { Store } from './store';

export interface SignIn {
  email: string;
  password: string;
}

/** What can be shown now: the data, or first a sign-in. */
export type Opened =
  | { kind: 'ready'; store: Store; email?: string }
  | {
      kind: 'signIn';
      /** Whether the server takes new accounts. `first` means that it has none yet. */
      signUp: 'first' | 'anyone' | 'nobody';
      /** What was open when the server stopped knowing who this is. It stays under the sign-in, so that nothing typed is lost. */
      before?: { store: Store; email: string };
    };

/** Where the data comes from. connect.ts and connect.web.ts make one. */
export interface Connection {
  /** Opens the data. Fails with a message for the person when that can't be done now. */
  open(): Promise<void>;
  /** Fails with the reason, such as a wrong password. */
  signIn(input: SignIn): Promise<void>;
  createAccount(input: SignIn): Promise<void>;
  signOut(): Promise<void>;
  /** Lets the person keep a file with everything. */
  saveBackup(): Promise<void>;
  /** Lets the person choose a backup. Nothing is replaced yet. */
  pickBackup(): Promise<Backup | undefined>;
}

export interface Backup {
  /** When it was made. */
  savedAt: number;
  /** Replaces everything. */
  restore(): Promise<void>;
}
