import { requireOptionalNativeModule } from 'expo';

interface Recents {
  hide(hidden: boolean): Promise<void>;
  coverWhenAway(on: boolean): Promise<void>;
  uncover(): Promise<void>;
}

const recents = requireOptionalNativeModule<Recents>('Recents');

/** Only on Android, from `modules/recents`. An iPhone takes its picture later, when the app has covered itself. */
export function hideInRecents(hidden: boolean): void {
  recents?.hide(hidden).catch((error) => console.warn('Love can be seen among the open apps', error));
}

/** Only on Android: the app gets empty when another app comes in front, and stays so until `uncover`. */
export function coverWhenAway(on: boolean): void {
  recents?.coverWhenAway(on).catch((error) => console.warn('Love can be seen before its lock', error));
}

export function uncover(): void {
  recents?.uncover().catch((error) => console.warn('Love stays covered', error));
}
