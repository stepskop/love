Phone navigation: a bar at the bottom with Overview, Incomes, Expenses, Investments and Taxes, and Settings in the top right corner.

- The current item is an `ink` pill with its icon and word. The others are icons only, in `ink-soft`.
- Every icon without a word needs an `aria-label`, so a screen reader still says its name.
- There is no menu, and five is as many as fit. Something new goes into one of the pages.
- Settings is a 44px button without a background, in the row of the title of every page. Its icon is above the right edge of the cards. On the Settings page it gets the `ink` circle and an `on-ink` icon, and no item of the bar is selected.
- In a browser, the admin of the server has a line Server, “Users and invites”, in Settings. In Server, the circle stays on Settings, with `aria-current="true"`.
- A page that opened from another one, such as Server or a tax preset, has a 44px arrow back before its title.
- The title row stays at the top while the page scrolls. The title keeps its 30px. The page goes on behind the row and is blurred there: 18px, with `page` over it, 80% at the top in dark mode and 84% in light mode. The blur ends 36px under the row, softly and without a line. It comes in 180 ms once the page is scrolled by 8px. Only on phones.
- A button that would be beside the title on the computer goes into a card, such as Refresh in Portfolio value.
- Leave room for the phone’s home bar under it.
- Classes: `f-tabbar`, `on` for the pill.
- Motion: the pill slides to the new item, also up to Settings and back. See Motion.
