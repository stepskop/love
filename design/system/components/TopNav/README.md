Desktop navigation, at the top of every page after sign-in. It sits on `page`, without a bar behind it.

- First row: the symbol and “Love” on the left, Settings on the right.
- Second row: six equal rectangles with an icon and a name. They wrap to more rows when the window is narrow.
- Only Overview, Spending and Investments show a number: free money, planned spending a month, and portfolio value.
- Invoices says how many are overdue, in `loss`. When none are, it shows only the name.
- The current page is an `ink` rectangle with `on-ink` text. Never the accent. In Settings, the round button is `ink` instead.
- A page inside a section, such as Tax setups, keeps its section selected, with `aria-current="true"`.
- On the phone, use TabBar.
- Class: `f-topnav`, with `aria-current="page"`.
- Motion: the `ink` rectangle slides to the page people open. See Motion.
