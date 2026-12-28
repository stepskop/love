import type { Option } from './choice';
import type { LabelledProps } from './Labelled';

export interface SelectProps<T extends string> extends LabelledProps {
  value: T;
  options: readonly Option<T>[];
  onChange(value: T): void;
  disabled?: boolean;
}

export const labelOf = <T extends string>(options: readonly Option<T>[], value: T) => options.find((option) => option.value === value)?.label ?? '';
