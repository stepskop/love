import type { LabelledProps } from './Labelled';

export interface DateFieldProps extends LabelledProps {
  /** "2038-04-08", or empty when nothing is picked yet. */
  value: string;
  onChange(value: string): void;
  /** The earliest date that can be picked. */
  min: string;
  /** Where the calendar opens on phones when nothing is picked yet. */
  start: string;
  disabled?: boolean;
}
