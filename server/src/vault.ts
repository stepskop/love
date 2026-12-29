import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const CIPHER = 'aes-256-gcm';
const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;

/** Encrypts the keys of outside services. Its own key is in a file outside the database, so a copy of the database opens nothing. */
export class Vault {
  constructor(private readonly key: Buffer) {
    if (key.length !== KEY_BYTES) throw new Error('The file in KEY_FILE has no key of Love. Use the one from before, or remove it to get a new one.');
  }

  /** The first start makes the file. */
  static async open(file: string): Promise<Vault> {
    await mkdir(dirname(file), { recursive: true });
    // "wx" never replaces a file, also when two servers start together.
    await writeFile(file, randomBytes(KEY_BYTES).toString('base64'), { flag: 'wx', mode: 0o600 }).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') throw error;
    });
    return new Vault(Buffer.from((await readFile(file, 'utf8')).trim(), 'base64'));
  }

  /** `owner` says who and what it is for. It opens only with the same one. */
  lock(text: string, owner: string): Buffer {
    const nonce = randomBytes(NONCE_BYTES);
    const cipher = createCipheriv(CIPHER, this.key, nonce).setAAD(Buffer.from(owner));
    const locked = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), locked]);
  }

  /** Undefined when it was locked with another key. */
  unlock(locked: Buffer, owner: string): string | undefined {
    try {
      const cipher = createDecipheriv(CIPHER, this.key, locked.subarray(0, NONCE_BYTES), { authTagLength: TAG_BYTES })
        .setAAD(Buffer.from(owner))
        .setAuthTag(locked.subarray(NONCE_BYTES, NONCE_BYTES + TAG_BYTES));
      return cipher.update(locked.subarray(NONCE_BYTES + TAG_BYTES), undefined, 'utf8') + cipher.final('utf8');
    } catch {
      return undefined;
    }
  }
}
