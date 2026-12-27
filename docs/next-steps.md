# Next steps

## 1. Repo and sync test

Goal: prove the two riskiest parts, browser storage and conflicts, before building real screens. Keep it plain. No design work yet.

Build:

- The repo layout from `architecture.md`, with one command to start the app and server, and one to run all tests.
- One income item with a name and an amount, saved on the device and editable offline.
- A small Go server with send and fetch, saving to SQLite. It can use one fixed test account.
- A status line: saved on this device, waiting to sync, synced, or failed.

It is done when all of these work and are covered by tests where possible:

- [ ] Works in Chrome, Safari and Firefox, and on a phone.
- [ ] Data is still there after a reload, and the web app opens with no network.
- [ ] Two browsers edit **different fields** offline. After syncing, both have both changes.
- [ ] Two browsers edit **the same field** offline. After syncing, both show the newer edit, and the older one is in the history.
- [ ] One deletes the item while the other edits it. It stays deleted on both.
- [ ] Sending the same change twice changes nothing.
- [ ] Losing the connection in the middle of a sync loses nothing.
- [ ] A device with a wrong clock can't win forever.
- [ ] Two tabs of the same browser don't damage the data.
- [ ] The Go program serves the web app from one file.

**Stop and discuss with the owner** if browser storage is unreliable. That changes the plan.

## 2. After that

1. `packages/core`: port `reference/` with tests, then add income, postponing and free money by month.
2. Theme generated from `design/system/tokens.json`: light, dark and eleven accents. Then the `ui/` components.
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

1. **Starting balance.** Free money starts at 0 Kč on 1 January in the design. Can people enter what they already have?
2. **Exchange rate.** Where does the Kč per euro rate come from, and how often does it change? The design uses a fixed 24.47.
3. **5-year returns.** Which price source? The design uses typed-in example values.
4. **Language.** The design is in English with Czech tax names. Will there be a Czech version?
5. **Years.** The design plans 2027. How does someone move to a new year, and does the old plan stay?
6. **Actual versus planned.** Does an invoice paid late, or for a different amount, change free money?
7. **VAT.** Not covered anywhere yet.

## Known differences between the screens and the design system

- The screens use 22 text sizes and the design system has 10. **The design system wins.**
- Light and Dark in Settings do nothing in the design, because it has separate dark screens. In the app they must work.
- Some portfolio numbers on the Overview and Investments screens come from a **real account**. Don't use them in tests or examples, and don’t put `design/` in a public repository. The design system repeats a few of them.
