# Next steps

## 1. Repo and sync test

Goal: prove saving, syncing and conflicts before building real screens. Keep it plain. No design work yet.

Build:

- The repo layout from `architecture.md`, with one command to start the app and server, and one to run all tests.
- One income item with a name and an amount. On a phone it is saved on the device and editable offline. In a browser it is saved on the server.
- A small server with Postgres. It can use one fixed test account.
- A status line. Phone: saved on this device, waiting to sync, synced, or failed. Browser: everything is saved, or no connection.

It is done when all of these work and are covered by tests where possible:

- [ ] Works in Chrome, Safari and Firefox, and on a phone.
- [ ] Two devices edit **different fields** offline. After syncing, both have both changes.
- [ ] Two devices edit **the same field** offline. After syncing, both show the newer edit, and the older one is in the history.
- [ ] One deletes the item while the other edits it. It stays deleted on both.
- [ ] A phone and a browser see each other's changes, with the same conflict rule.
- [ ] Sending the same change twice changes nothing.
- [ ] Losing the connection in the middle of a sync loses nothing.
- [ ] Losing the connection in the browser says so, and keeps what was typed.
- [ ] A device with a wrong clock can't win forever.
- [ ] Self-hosting starts with one command.

## 2. After that

1. `packages/core`: port `reference/` with tests, then add income, postponing and free money by month. **Built.**
2. Theme generated from `design/system/tokens.json`: light, dark and eleven accents. Then the `ui/` components. **Built**, except for the table and charts.
3. Incomes, Expenses, Taxes and Overview, since they need no outside service. **Built.**
4. Real accounts, first start, sign-in, first sync, backup and restore. **Built.** Try it on a real phone. "Hosted for you" is hidden until there is such a server (`EXPO_PUBLIC_HOSTED_URL`). The finished phone app will also need permission for `http://` in the home network, which Expo Go already has.
5. Trading 212 and Investments. Fakturoid and Invoices. **Built:** connected apps, the portfolio from Trading 212, AutoInvest with its projection, Invoices with Fakturoid, and what the Overview shows of them. Neither service was tried with a real account yet.
6. Desktop app, then widgets.

## Not designed yet

Ask before inventing these. Incomes and Expenses needed some of them, so they have a simple version, in *italics*:

- Pull-up menu on the phone and dialog on desktop
- Empty screens for a new user. *Incomes says to add an income for each client or job.*
- Offline, syncing and "sync failed" messages. *Settings always shows the state. In the browser, every screen says when nothing can be saved.*
- How something looks while it is pressed. *Nothing changes yet. Under the mouse it does, see “States” in the design system.*
- Confirming or undoing a delete. *Removing asks nothing, and shows Undo until the app is closed or something else is removed.*
- Renaming or removing an income. *“Edit” beside its name.*
- Saving a form. *Save is at the bottom, and there is no Cancel. The form closes after saving. With unsaved changes, closing it asks first. One exception: when the browser's back button goes to another tab of the app, nothing is asked, because the form stays there with what was typed.*
- The first and last month of an item, and a later amount such as a raise. *From and To in the form, and “Add a change” under the amount, with past ones folded into “Earlier amounts”. New items start in January of the planned year and don't end.*
- Editing expenses on a wide screen. The design has fields in every row, with no place for from, to and changes. *Rows show text, and pressing one opens the form in a window over the page.* Incomes and Taxes work the same way, with a summary beside the list. The owner chose this in December 2026.
- Choosing how to be taxed, and changing it. *No taxes at first. A preset is used from its own page, with the month it starts in. New rates are a copy that starts later.* The owner approved the design in December 2026.
- The day and month when a tax is paid. *Two fields under “Taken before I’m paid”.*
- Postponing a whole invoice at once, as in “Northwind invoice”. *Each item of the invoice has its own line.*
- Entering what someone already has. *“Edit” after the note under the chart of the Overview.*
- The Overview before there is any data, or taxes. *It says what to add first, and that no taxes are taken off.*
- Editing the taxes. *The name, limit and start have one form, and every tax and shared value its own, so that one form is open at a time.*
- Earlier values of a field. *They are kept, but no screen shows them.*
- Creating an account in detail. *Only an email and a password. The first person on a server creates its first account, and others need an invite, unless `SIGN_UP=open`. Emails aren't checked, because the server can't send any.*
- A forgotten password. *A command on the server, `reset-password`.* The owner chose it in December 2026. *The admin can also set a new one for others.*
- Users and invites. *A page “Server” for the admin, in a browser.* The owner chose the place and approved the design in December 2026.
- Signing in in a browser. *The same card without the choice of a server.*
- Connecting Trading 212. *A form with the key and its secret, from Investments or Settings.*
- Connecting Fakturoid. *A form with the Client ID, Client Secret and a contact email, from Invoices or Settings.*
- A client with another name than the income. *“Fill in from” in the new invoice, remembered.*
- Emailing an invoice to the client. *Not from Love. A link opens it in Fakturoid.*
- The goal date. *Typed in as 8.4.2038.*
- Widgets

## Open questions for the owner

The calculations use the assumption written in *italics* until the owner decides.

1. **Starting balance.** Free money starts at 0 Kč on 1 January in the design. Can people enter what they already have? *Yes, on the Overview, with the month it is from. While it isn’t filled in, free money starts from 0 Kč in January of the planned year, so it starts again when the year changes.*
2. **Exchange rate.** Where does the Kč per euro rate come from, and how often does it change? The design uses a fixed 24.47. *One rate for each currency, used for every month of the plan. Until this is decided, incomes can only be in Kč.* For the portfolio and AutoInvest it is the daily rate of the Czech National Bank, fetched with Refresh. The last one is kept when there is no new one. The owner hasn't confirmed it. The source is in one place, `packages/connections/src/rates.ts`.
   - **From which month does investing count?** *From the start of the plan, as in the design, also in months that have passed. AutoInvest has no first month.* The owner hasn't confirmed it.
3. **5-year returns.** Which price source? The design uses typed-in example values. *The return is passed in, and an average above 20% counts as 20%, as in the design.* People type it in for each instrument. The owner hasn't confirmed it.
4. **Language.** The design is in English with Czech tax names. Will there be a Czech version?
5. **Years.** The design plans 2027. How does someone move to a new year, and does the old plan stay? *There is one plan without an end. Items have a first and last month, so old years stay as they were. New tax rates are a new setup from January. The app shows the current year, and in December the next one.*
6. **Actual versus planned.** Does an invoice paid late, or for a different amount, change free money? *No. Free money comes only from the plan. An unpaid invoice only shows in “Coming up”, with its due date.*
7. **VAT.** Not covered anywhere yet. *All amounts are without VAT, and Love doesn’t issue invoices for accounts that pay it.*
8. **Insurance paid during the year.** With paušální výdaje, the design pays all insurance in the following year. In reality a minimum is paid every month, at least 8 769 Kč in 2027, and only the rest in the following year. *As in the design, so free money looks too high in the first year.*
9. **Yearly expenses.** The design has "a year" without a month. *It is paid in one month, the one in “From”.*
10. **Limit of paušální daň.** 1 500 000 Kč with the lowest payment is only for people with at least 75% of income from work with 80% or 60% expenses. For others the limit is 1 000 000 Kč, or 1 500 000 Kč with a payment of 16 745 Kč. *The template keeps 1 500 000 Kč and 9 661 Kč, as in the design.*
11. **A job and freelance work at the same time.** Each has other taxes. *One setup is used for all income. The calculations can already use one for each income.*

## Known differences between the screens and the design system

- The screens use 22 text sizes and the design system has 10. **The design system wins.**
- Light and Dark in Settings do nothing in the design, because it has separate dark screens. In the app they must work.
- Some portfolio numbers on the Overview and Investments screens come from a **real account**. Don't use them in tests or examples, and don’t put `design/` in a public repository. The design system repeats a few of them.
