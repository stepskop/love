Name on the left, amount on the right. The basic way this app shows money.

- Plain rows have a `line` under them. Rows you can pick have none, and the picked one is filled with `accent-tint`.
- A row that opens a form ends with “Edit” in `accent-text`, 24px after the amount. On the phone it ends with the `forward` icon in `ink-muted` instead. The whole row is the button.
- A row without either is only a result, and can't be pressed.
- In a narrow list on a computer, and in the one-time expenses on the Overview, a row with the `forward` icon is one line, 52px high. What the second line would say is after the name.
- A second line is 14px and says when or what, not more numbers.
- Amounts never wrap. Long names do.
- Classes: `f-row`, `f-row edit` on a `button`, or `f-pick` with `aria-pressed`.
- Motion: the row stays where it is while its form is open over the page. A removed row folds up. See Motion.
