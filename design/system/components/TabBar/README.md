Phone navigation at the bottom: Overview, Incomes, Expenses, Investments and More.

- The current item is an `ink` pill with its icon and word. The others are icons only, in `ink-soft`.
- Every icon without a word needs an `aria-label`, so a screen reader still says its name.
- More opens a sheet from the bottom with Invoices, Taxes and Settings. In a browser, the admin of the server also has Server, “Users and invites”, above Settings. The page behind it is dimmed. Tap outside or tap More again to close it.
- In Invoices, Taxes, Server and Settings, the pill sits in the More place and shows that name. Tapping it opens the sheet.
- Leave room for the phone’s home bar under it.
- Classes: `f-tabbar`, `on` for the pill, and `f-sheet`.
- Motion: the pill slides to the new item. The More sheet slides up and can be pulled down to close. See Motion.
