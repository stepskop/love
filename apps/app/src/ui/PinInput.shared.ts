import type { IconName } from './Icon';

export interface PinInputProps {
  /** For screen readers: "PIN". */
  label: string;
  value: string;
  length: number;
  /** Only digits, and never more than `length`. */
  onChange(value: string): void;
  /** Under the digits. A mistake, or how long to wait. */
  message?: string;
  wrong?: boolean;
  disabled?: boolean;
  /** On the blurred page of a phone. */
  blurred?: boolean;
  /** Another way in, such as Face ID. */
  other?: { icon: IconName; label: string; onPress(): void };
}

export const typedOf = ({ value, length }: Pick<PinInputProps, 'value' | 'length'>) => `${value.length} of ${length} digits`;
