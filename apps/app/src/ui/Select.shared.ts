import type { ReactNode } from 'react';

import type { Option } from './choice';
import type { LabelledProps } from './Labelled';

export interface SelectProps<T extends string> extends LabelledProps {
  value: T;
  options: readonly Option<T>[];
  onChange(value: T): void;
  disabled?: boolean;
  /** Drawn instead of the field, such as a title that can be changed. All of it opens the list, so it is at least 44px high. */
  children?: ReactNode;
}

export const labelOf = <T extends string>(options: readonly Option<T>[], value: T) => options.find((option) => option.value === value)?.label ?? '';
