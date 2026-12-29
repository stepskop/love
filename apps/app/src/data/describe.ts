import type { Status } from './store';

/** Why something wasn't sent, or why it isn't known whether it was. */
export function whyNotSynced(status: Status): string {
  if (status.kind === 'signedOut') return 'The server signed you out. Close this and sign in again first.';
  if (status.kind === 'failed') return `Sync failed: ${status.message}.`;
  return 'There is no connection to the server. Try again later.';
}

export function describeStatus(status: Status): string {
  switch (status.kind) {
    case 'saved':
      return 'Saved on this device';
    case 'waiting':
      return `Saved on this device. ${status.count} ${status.count === 1 ? 'change' : 'changes'} waiting to sync`;
    case 'synced':
      return 'Synced';
    case 'failed':
      return `Sync failed: ${status.message}. Your data is saved on this device.`;
    case 'signedOut':
      return 'The server signed you out. Your data is saved on this device. Sign in again to sync it.';
    case 'online':
      return 'Everything is saved';
    case 'offline':
      return `${status.message} Changes can’t be saved until it is back.`;
  }
}
