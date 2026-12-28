import { formatMoney, type Money } from '@love/core';

import { Text, type TextProps, type TextType } from './Text';

export interface AmountProps extends Omit<TextProps, 'children' | 'type'> {
  money: Money;
  /** One `amountHero` or `amountLarge` on a screen. With `heading` it is only as big as one. */
  type?: Extract<TextType, `amount${string}` | 'bodyStrong' | 'heading' | 'subheading'>;
  /** For a change: "+€2 411". */
  sign?: boolean;
}

/** Money on one line. Use the color `profit` only for growth and money that is left, and `loss` for what is lost, late or missing. */
export function Amount({ money, type = 'bodyStrong', sign, ...props }: AmountProps) {
  return (
    // A very long amount gets smaller instead of breaking over two lines.
    <Text type={type} role={type.endsWith('heading') ? 'none' : undefined} numberOfLines={1} adjustsFontSizeToFit {...props}>
      {formatMoney(money, { sign })}
    </Text>
  );
}
