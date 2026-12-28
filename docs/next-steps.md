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
2. Theme generated from `design/system/tokens.json`: light, dark and eleven accents. Then the `ui/` components. **Built**, except for navigation, the table and charts.
3. Income, Spending, Taxes and Overview, since they need no outside service.
4. Real accounts, first start, sign-in, first sync, backup and restore.
5. Trading 212 and Investments. Fakturoid and Invoices.
6. Desktop app, then widgets.

## Not designed yet

Ask before inventing these:

- Pull-up menu on the phone and dialog on desktop
- Empty screens for a new user
- Offline, syncing and "sync failed" messages
- Hover and pressed looks
- Confirming or undoing a delete
- Creating an account in detail, and a forgotten password
- Widgets
- Animations

## Open questions for the owner

The calculations use the assumption written in *italics* until the owner decides.

1. **Starting balance.** Free money starts at 0 Kč on 1 January in the design. Can people enter what they already have? *Yes. The plan has a starting balance, and it is 0 unless it is filled in.*
2. **Exchange rate.** Where does the Kč per euro rate come from, and how often does it change? The design uses a fixed 24.47. *One rate for each currency, used for every month of the plan.*
3. **5-year returns.** Which price source? The design uses typed-in example values. *The return is passed in, and an average above 20% counts as 20%, as in the design.*
4. **Language.** The design is in English with Czech tax names. Will there be a Czech version?
5. **Years.** The design plans 2027. How does someone move to a new year, and does the old plan stay? *There is one plan without an end. Items have a first and last month, so old years stay as they were. New tax rates are a new setup from January.*
6. **Actual versus planned.** Does an invoice paid late, or for a different amount, change free money? *No. Free money comes only from the plan.*
7. **VAT.** Not covered anywhere yet. *All amounts are without VAT.*
8. **Insurance paid during the year.** With paušální výdaje, the design pays all insurance in the following year. In reality a minimum is paid every month, at least 8 769 Kč in 2027, and only the rest in the following year. *As in the design, so free money looks too high in the first year.*
9. **Yearly spending.** The design has "a year" without a month. *It is paid in one month, which the item must have.*
10. **Limit of paušální daň.** 1 500 000 Kč with the lowest payment is only for people with at least 75% of income from work with 80% or 60% expenses. For others the limit is 1 000 000 Kč, or 1 500 000 Kč with a payment of 16 745 Kč. *The template keeps 1 500 000 Kč and 9 661 Kč, as in the design.*

## Known differences between the screens and the design system

- The screens use 22 text sizes and the design system has 10. **The design system wins.**
- Light and Dark in Settings do nothing in the design, because it has separate dark screens. In the app they must work.
- Some portfolio numbers on the Overview and Investments screens come from a **real account**. Don't use them in tests or examples, and don’t put `design/` in a public repository. The design system repeats a few of them.
