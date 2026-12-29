export interface ServerAddress {
  /** Without a path, such as "https://love.example.com". */
  url: string;
  /** On the home network, where it also works without https, but only there. */
  home: boolean;
}

/** What someone typed as the address of their server. Nothing if it can't be used safely. */
export function toServerAddress(text: string): ServerAddress | undefined {
  // The phone has no complete URL class.
  const [, scheme, host, port = ''] = /^(https?):\/\/([a-z0-9.-]+)(:\d{1,5})?\/*$/.exec(text.trim().toLowerCase()) ?? [];
  if (!scheme || !host) return undefined;
  const home = isHome(host);
  if (scheme === 'http' ? !home : !home && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return undefined;
  return { url: `${scheme}://${host}${port}`, home };
}

/** Passwords and money must not go over the internet without https, so this has only addresses that never leave the house. */
function isHome(host: string): boolean {
  if (host === 'localhost' || /^[a-z0-9-]+\.local$/.test(host)) return true;
  const parts = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)?.slice(1).map(Number);
  if (!parts || parts.some((part) => part > 255)) return false;
  const [a, b] = parts as [number, number];
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}
