/** Lets the web app open with no network. Not in development, where it would show old code. */
export function keepOffline() {
  if (__DEV__ || !navigator.serviceWorker) return;
  navigator.serviceWorker.register('/sw.js').catch((error) => console.warn('Love won’t open offline', error));
}
