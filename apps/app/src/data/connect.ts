import { openStore } from './open';
import type { StoreApi } from './store';

export interface Listener {
  onChange(): void;
  /** True while another browser tab has the database open but doesn't answer. Never happens on a phone. */
  onBlocked(blocked: boolean): void;
}

/** Phones have one copy of the app running, so it opens the database directly. */
export async function connect(listener: Listener): Promise<StoreApi> {
  const store = await openStore(process.env.EXPO_PUBLIC_SERVER_URL);
  store.subscribe(listener.onChange);
  return store;
}
