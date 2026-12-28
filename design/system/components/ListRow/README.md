Name on the left, amount on the right. The basic way this app shows money.

- Plain rows have a `line` under them. Rows you can pick have none, and the picked one is filled with `accent-tint`.
- A row that opens a form ends with “Edit” in `accent-text`, 24px after the amount. On the phone it ends with the `forward` icon in `ink-muted` instead. The whole row is the button.
- A row without either is only a result, and can't be pressed.
- A second line is 14px and says when or what, not more numbers.
- Amounts never wrap. Long names do.
- Classes: `f-row`, `f-row edit` on a `button`, or `f-pick` with `aria-pressed`.
- Motion: on desktop a row grows into its form and closes back after saving. A removed row folds up. See Motion.
