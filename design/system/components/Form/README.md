Where people add or change something. It opens over the page, never inside the list.

- **Wider than a phone** (over `size-phone`): a window in the middle, up to `size-form` wide, `radius-sheet` corners. Cross on the left, name in the middle, trash on the right.
- **Phone:** a pull-up from the bottom, always as wide as the screen.
- **Phone, long form:** almost as high as the screen, over the bottom bar too. The way back with the page’s name on the left, the form’s name in the middle, trash on the right.
- **Phone, short form** of one or two fields: as high as its content. Cross on the left, name in the middle, trash on the right.
- The top and the wide Save at the bottom stay in place. Only the fields scroll.
- The page behind is dimmed with `veil` and stays where it was.
- The cross, the way back, pressing outside, Escape and pulling down on the phone all close it. If something changed, ask first: “Save your changes?”
- Trash is there only for things that already exist. It removes at once, closes the form and offers Undo at the bottom of the screen. See Notice.
- A mistake keeps the form open, with the reason under its field.
- The cross and the trash are icons without a word, so they need an `aria-label`: “Close”, “Remove Base pay”.
- The keyboard stays inside while it’s open, and returns to the line it came from.
- Classes: `f-veil` around `f-form`, with `big` or `small` on the phone and `phone` on the veil. Inside: `header` with `back` and `trash`, `main`, `footer`.
- Motion: the window fades in and rises, the pull-up slides up. See Motion.
