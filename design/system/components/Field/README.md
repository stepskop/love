A soft grey box without a border, 48px high, for text, numbers, dates and formulas. The label sits above it in `ink-muted`.

- Shown above: normal, being edited, with a mistake, formula, empty and switched off.
- Being edited: a 2px `accent` outline. Mistake: a 1px `loss` outline plus a sentence that says how to fix it.
- Put the unit in the label (“Goal, €”), or right after the field in a row.
- An amount that is more or less than something has `minus` and `plus` at its start, because the number keyboard of the iPhone has no minus. The chosen one is filled with `ink`. A typed sign chooses it too.
- A value that can't be changed is plain text, never a grey box.
- Numbers are aligned right in lists and left in forms. No little up and down arrows.
- Dates use the phone's or browser's own picker.
- Classes: `f-label`, `f-field` with `error` or `formula`, `f-hint` with `error`.
