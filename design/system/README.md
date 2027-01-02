Love is a calm personal finance app. The name is Czech slang for money and has two syllables, “lo-ve”. White cards on a soft grey page, one big number per screen, and color only where it means something.

## Principles

1. **One answer first.** Each screen opens with the number people came for. Details follow in rows.
2. **Color has a job.** `profit` is always green and `loss` is always red-orange. The accent is for actions, and people can change it, so it never means good or bad.
3. **Reading first, editing second.** Show values as text. Fields appear after Edit, in a window over the page with one Save button. Close it after saving, and mark the line “Saved” for a few seconds. Ask in a dialog before unsaved changes are lost.
4. **Say it in words.** Every color, stripe and icon has a word next to it. Exceptions: in the phone’s bottom bar, only the current item shows its word, and a form’s cross and trash and Refresh in Investments are icons only.
5. **Works offline**, except in a browser. Never block the screen while something syncs.

## Writing

- Plain English, sentence case, no exclamation marks and no emoji.
- Speak to the person as “you”. Settings they turn on may say “my”: “Reaches my bank account”.
- Buttons name what happens: “Issue in Fakturoid”, “New invoice”, “Sync now”.
- Mistakes say how to fix them: “Start with https://”.
- Be honest about guesses: “Past returns don’t predict future ones.”
- The app is always “Love”, with a capital L. In a sentence, write “the Love app” when it could be read as the English word.
- Keep Czech tax names as they are: paušální daň, paušální výdaje.
- Amounts: “72 369 Kč”, “€20 503”, “−9 661 Kč”, “+€4 314 (26.6%)”. Dates in text: “8 Jan”, “April 2038”.

## Color

- Put `card` on `page`. Put `field` only on `card`.
- Text is `ink`. Second lines are `ink-soft`, labels and hints `ink-muted`.
- A selected tab, filter or page is `ink` with `on-ink`. The accent is for the main button, links, checkboxes, progress and focus.
- The accent has eleven versions. Blue is the default. For another one, such as violet, swap `accent` and `accent-text` for `accent-violet`, `accent-tint` for `accent-violet-tint`, `chart-band` for `accent-violet-band`, and `chart-income-once` for `accent-violet-pale`. Green and yellow have their own `accent-text`, and yellow also its own `on-accent`. For links under the pointer, use the text color with an underline, except in blue, which has `accent-text-hover`.
- Charts use the accent and its paler shade, `chart-band`, plus neutral greys. One-time income on Incomes is `chart-income-once`, which is the paler shade in light mode and a much lighter one in dark mode. The other chart colors follow by themselves. Two accents need a swap: with yellow, `chart-once` becomes `accent-yellow-once`, and with green, `chart-savings` becomes `accent-green-savings`.
- Greys are neutral in both modes, never tinted. Dark mode has a black `page` and near-black cards. In both modes the page is darker than the cards, never the other way round. Use the same names; the values change.

## Type

- Figtree for everything, JetBrains Mono only for formulas.
- Digits are always equally wide.
- `body` is 16px on the phone, `body-desktop` 15px on desktop. Weight 600 for values and actions, 700 for headings and big amounts.
- Nothing below 14px, before the 80% on desktop, except `caption` for bottom tabs and chart labels on the phone.

## Editing

The same on every screen:

- A line people can change ends with a blue “Edit” after its amount. Pressing anywhere on the line works too. On the phone it ends with a small grey arrow, because there is no room for the word. A narrow list on a computer, such as the one-time expenses on the Overview, has the arrow too.
- A card people can rename or change has “Edit” next to its name. It never sits at the bottom of the card.
- A line without “Edit” or an arrow is only a result, such as “Reaches your bank”.
- Adding is blue text under the list: “Add tax”, “Add one-time expense”.
- The form opens over the page, never inside the list: a pull-up from the bottom on the phone, as wide as the screen and over the bottom bar, and a narrow window on anything wider. See Form.

## Space, corners and layout

- **Desktop is drawn at 80%.** Sizes here are before that, so `body-desktop` is 12px on the screen and `size-touch` 35px. Text, controls and spaces shrink together. The phone keeps the full size, and what a finger taps never gets under `size-touch`.
- Desktop: content up to `size-page`, cards `space-20` apart, `space-28` inside.
- Phone: cards `space-16` apart, `space-16` at the sides.
- The bigger the thing, the rounder: `radius-field`, `radius-row`, `radius-card`. Anything you press to act or choose is a full pill.
- No shadows and no borders around cards. Lines only between rows.
- Desktop shows a list with a summary beside it. The phone shows one column. Forms open over both, and the page behind stays where it was.
- Everything you can tap is at least `size-touch` high, before the 80% on desktop.

## States

- Focus from the keyboard: a 3px `ink` outline, 2px away. A field being edited: a 2px `accent` outline.
- Switched off: fields at 60%, buttons at 50%.
- Under the mouse, what can be pressed changes within 180 ms. What is already chosen doesn't, and a finger never leaves it on:
  - Buttons, tabs, filters, dropdowns and months: 8% `ink` over their background, 16% on the main button. On an accent that is almost as light or dark as `ink`, such as yellow in dark mode, 16% `on-accent` instead.
  - Navigation tiles, the round Settings and Server buttons and cards: a 2px `button-quiet` ring. They would look like `page` if they got darker.
  - Lines with “Edit”: a `field` background, `space-12` wider on both sides than the text.
  - Time ranges: a `field` background.
  - Links and text buttons: `accent-text-hover`, or an underline when the accent isn't blue. Removing goes from `loss` to `on-loss-tint`.
  - Checkboxes and colors: a darker edge.
- An open dropdown on desktop: a `field` background, `radius-field`, a 1px `button-quiet` edge and a tick at the chosen option. It opens at once. Phones, Firefox and Safari show their own list.
- Scroll bars on desktop: 6px wide, round, `control-edge`, and `ink-muted` under the mouse. No track and no arrows. Phones keep their own.
- Motion: things move smoothly to their new place in about 0.3 seconds. See `Motion.md` for the times and the four places that move.

## Logo

A blue heart and a €, leaning away from each other: love and money. The files are in `assets/Logo` of the design system on claude.ai. The app’s own drawings are in `design/icon/`, one for each use: iPhone, iPhone tinted, three layers for Android, one without a background for browser tabs, whose colors follow light and dark mode (`browser.svg`), and a flat one on black for browsers that can’t show it (`small.svg`). The files in `apps/app/assets/` and `apps/app/public/` are made from them. The corners are square because the phone cuts the shape itself.

- **App icon:** `app-icon.svg`, glass on black. This is the default look on phones and desktop.
- **Symbol:** the heart and € without a background. Use `symbol-on-light.svg` on `card` and `page` in light mode, and `symbol-on-dark.svg` in dark mode.
- **One color:** `symbol-black.svg` or `symbol-white.svg`, only where color isn’t possible, such as Android themed icons.
- The logo is always blue. It doesn’t follow the accent people choose in Settings.
- Keep the tilt, the order and the space between the two. Don’t add effects to the flat versions.
- Leave free space around the symbol, at least a quarter of its height. Never smaller than 16px.
- In text, write “Love” in Figtree 700. The desktop navigation shows the symbol next to it.
- Browser tabs use the symbol, without a background.

## Icons

Simple line icons in `assets/Icons`, always with a word, except small arrows, `check` before “Saved”, the phone’s bottom bar, the round Settings and Server buttons, `refresh` beside how old the data is, `calendar` in RangePills, `close` and `trash` at the top of a form, and `face`, `fingerprint` and `delete` where a PIN is typed. Those need an `aria-label`. No emoji.

## Building with it

- `tokens.json` is the source of every value. In the app, generate the theme for light, dark and each accent from it, and don't type colors or sizes by hand.
- Build components from the tokens and each component's guide in `components/`.
