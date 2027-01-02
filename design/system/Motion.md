# Motion

Smooth: things move to their new place and slow down at the end. Nothing bounces. Motion shows what changed, so anything that explains nothing stays still.

## Times

| What | Time | How |
|---|---|---|
| Something changes place or size | 280 ms | Starts fast and slows down (ease-out, `cubic-bezier(0.16, 1, 0.3, 1)`) |
| Something appears or goes away | 180 ms | Fades, same curve |
| An amount changes | 420 ms | Counts to the new value, same curve, never past it |

## Where things move

1. **Months and ranges.** The highlight slides to the picked month and the amounts count. When the range changes, the bars grow or shrink into the new one.
2. **Editing, saving and removing a line.** A form in a window fades in and rises 16px while the page behind it dims. On the phone it slides up from the bottom, over the bottom bar, and can be pulled down to close. It closes the same way back. In the iPhone app, a form that leaves together with the keyboard starts slowly instead (`cubic-bezier(0.4, 0, 0.6, 1)`), because it has a longer way. After saving, the “Saved” check is drawn on the line and the amount counts. A removed line folds up, and Undo unfolds it. The notice with Undo fades in and rises 16px at the bottom of the screen, and the page doesn’t move for it.
3. **Moving between pages.** The `ink` tile or pill slides to the page people open. On a computer the next page is just there. On the phone the pages are beside each other, in the order of the bar: what is under the title slides by the whole width, and the title changes at once, without an animation. Under a finger it changes when the finger lets go and the next page opens. In the iPhone and Android apps, a finger can slide to the next page too, but not in a browser. It opens past 40% of the width or after a quick move, and comes back otherwise. Swiping over the chart still picks a month. Settings in the corner is one icon for all pages, so it stays, and the pill slides up to it from the bar and back.
4. **Scrolling on a computer.** The navigation stays at the top. Once the page is scrolled by 88px it shrinks by itself into one slim bar in 280 ms, and it grows back within 8px of the top. The tiles keep their width and only get lower while they go straight up. The symbol and the round buttons step out to the sides a little faster than that, so no tile passes over them. “Love” fades out, and the numbers move beside the names, or fade out when they don’t fit.
5. **Postponing income.** The bar towards the yearly limit shrinks or grows and the total counts. The bar changes to `loss-fill` past the limit.

6. **Opening the app.** The logo is alone in the middle, 88px high, for at least 600 ms. Then the page fades in, and the logo moves to its place in the navigation. On the phone, which has no logo there, it fades out with the page coming in. It is the only thing with a minimum time, because a shorter look at it is only a flash.
7. **Refreshing.** The Refresh icon in Investments turns evenly, once in 900 ms, until the answer is there, and then ends the turn it is in.

The color of a TabSwitch slides to the chosen option. Everything else changes at once.

## Rules

- Nothing waits for an animation, except for the logo when the app opens. People can press the next thing right away, and a move turns around from where it is.
- Nothing plays by itself when people come back to a page, and nothing moves under the pointer.
- When a phone or computer asks for less motion, everything changes at once. The logo still has its 600 ms.
- In the bar of the phone, an icon and its word get their `on-ink` color only where the pill already is, so they can always be read.
- Screen readers get the final amount, not the numbers in between.

The playable version is on the Motion page of the “Love app” design.
