import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const exe = process.platform === 'win32' ? '.exe' : '';

/** Starts a program with its output on this terminal. npm and npx are scripts on Windows, so they need a shell there. */
export function start(command, args, { cwd = root, env } = {}) {
  const shell = process.platform === 'win32' && (command === 'npm' || command === 'npx');
  return spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: 'inherit', shell });
}

/** Runs a program to its end, and stops this script if it fails. */
export function run(command, args, options) {
  return new Promise((resolve) => {
    const child = start(command, args, options);
    child.on('error', (error) => {
      console.error(`Could not start ${command}: ${error.message}`);
      process.exit(1);
    });
    child.on('exit', (code) => (code === 0 ? resolve() : process.exit(code ?? 1)));
  });
}
