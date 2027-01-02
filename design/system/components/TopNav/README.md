Desktop navigation, at the top of every page after sign-in. It sits on `page`, without a bar behind it until the page scrolls.

- First row: the symbol and “Love” on the left, Settings on the right. In a browser, the admin of the server has Server before it, 8px apart. Both are round 44px buttons without a background, and get a little of `ink` behind them under the mouse.
- Second row: six equal rectangles with an icon and a name. They wrap to more rows when the window is narrow.
- Only Overview, Expenses and Investments show a number: free money, planned expenses a month, and portfolio value.
- Invoices says how many are overdue, in `loss`. When none are, it shows only the name.
- It stays at the top while the page scrolls. Once the page is scrolled by 88px it is one slim bar, 60px high, with everything in one row. Within 8px of the top it is whole again.
- In the slim bar, the rectangles are as wide as the page, like the tall ones: 44px high, 12px apart, with `card` behind them and 12px corners. They go straight up. The symbol and the round buttons step out to the sides, and “Love” is hidden. When the window has no room beside the page, the rectangles get narrower instead.
- In the slim bar, a number is beside its name, 14px and bold, but only when all numbers fit: with five sections, and not with six. Otherwise none is shown. How many invoices are overdue always stays. It goes under the name when there is no room beside it. In the narrowest windows the icons are hidden.
- A page opened from it always starts at its top. Pressing the current place goes back up.
- While the page is under it, it is filled with `page` and has a 1px line in `button-quiet` at the bottom. The line goes to both edges of the window, also over the scroll bar.
- The current page is an `ink` rectangle with `on-ink` text. Never the accent. In Settings and Server, their round button is an `ink` circle instead.
- A page inside a section, such as Tax setups, keeps its section selected, with `aria-current="true"`.
- **Desktop app on Windows:** the first row is the title bar of the window, 60px high and from edge to edge. The symbol and “Love” are 16px from the left edge. Settings is 8px and a 1px `button-quiet` line before the buttons of the window, which have the size and the red close button that Windows gives them. The rectangles are right under it, as wide as the page, and the bar shrinks once the page is scrolled by 74px. In the slim bar the symbol and the buttons stay where they are, with the rectangles between them. In a narrow window, the same bar with only the symbol, “Love” and the buttons is over the page.
- **Mac app:** the same as on Windows, but the three buttons of the Mac are on the left, in the middle of the bar. The symbol is 94px from the left edge, which is not scaled, and Settings is at the right edge without a line before it.
- On the phone, use TabBar.
- Class: `f-topnav`, with `aria-current="page"`.
- Motion: the `ink` rectangle slides to the page people open, and the bar shrinks and grows by itself in 280 ms. See Motion.
- Class for the slim bar: `slim` beside `f-topnav`.
