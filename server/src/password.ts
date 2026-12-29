import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

/** Asks in the terminal without showing what is typed. Takes the first line if the input is a file or another program. */
export async function askPassword(question: string): Promise<string> {
  const { stdin, stdout } = process;
  const hidden = new Writable({ write: (_, __, done) => done() });
  const lines = createInterface({ input: stdin, output: hidden, terminal: stdin.isTTY });
  lines.on('SIGINT', () => process.exit(130));
  if (stdin.isTTY) stdout.write(question);
  try {
    for await (const line of lines) return line;
    throw new Error('Enter a new password.');
  } finally {
    lines.close();
    if (stdin.isTTY) stdout.write('\n');
  }
}
