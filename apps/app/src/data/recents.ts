import { requireOptionalNativeModule } from 'expo';

const recents = requireOptionalNativeModule<{ hide(hidden: boolean): Promise<void> }>('Recents');

/** Only on Android, from `modules/recents`. An iPhone takes its picture later, when the app has covered itself. */
export function hideInRecents(hidden: boolean): void {
  recents?.hide(hidden).catch((error) => console.warn('Love can be seen among the open apps', error));
}
