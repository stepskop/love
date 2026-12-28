import { Platform } from 'react-native';

export interface Option<T extends string> {
  value: T;
  label: string;
}

/** Tells screen readers which button of a group is on. Browsers and phones have different words for it. */
export function chosen(on: boolean) {
  return Platform.OS === 'web' ? { 'aria-pressed': on } : { 'aria-selected': on };
}
