# Architecture

## Decisions

**Decided by the owner**

- Native feel on the phone: React Native, not plain React in a wrapper.
- Go on the server, also to learn it.
- Offline first, data on the device, server optional (self-hosted or hosted).
- The server may read the data. No end-to-end encryption.
- Outside services are called on request and counted.
- Shared files by default, with as few platform-specific files as possible.
- How data is saved and synced: a typed `Store` with a table for each kind of object, and a synced list of changes underneath. SQLite on both the device and the server.
- The name Love, the final screens and the design system.

**Proposed and not objected to.** Follow these, and raise it if you find a good reason not to:

- Expo, Tauri for desktop.
- Our own small sync instead of a ready-made tool, because each account has one user and little data.
- The sync and conflict rules below.
- `love` for the repository and `loved` for the server program. The LÖVE game engine already uses `love` as its command.

**Considered and dropped, don’t bring back without asking:** Flutter, PostgreSQL and MongoDB, JavaScript on the server, an investments screen built around pies, a currency switch on Investments, reading Trading 212's private API.

## Repository

```
love/
├─ apps/
│  ├─ app/                 Expo: iOS, Android and web
│  │  └─ src/
│  │     ├─ app/           pages and navigation
│  │     ├─ features/      income/, invoices/, taxes/ ...
│  │     ├─ ui/            Button, Field, TabSwitch, Sheet, DataTable
│  │     └─ data/          the Store, SQLite, sync
│  └─ desktop/             Tauri, wraps the web build
├─ packages/
│  ├─ core/                formulas, taxes, projections, free money
│  └─ api-client/          generated TypeScript
├─ api/openapi.yaml
├─ tests/                  sync and browser tests, using the real server
├─ scripts/                the commands in package.json
├─ server/                 Go
│  ├─ cmd/loved/main.go
│  └─ internal/            api/ auth/ sync/ trading212/ fakturoid/ store/ web/
├─ design/                 screens and design system
└─ docs/
```

- `ui` and `data` stay inside the app until a second app needs them.
- Go's `embed` can't read files outside its own package folder, so a release builds the web app, copies it into `server/internal/web/`, then compiles Go. The result is one file.
- Wide and narrow layouts are expected for Overview, Income, Invoices, Taxes, Spending and Investments. The other screens can adapt with one layout.

## Data on the device

Screens read and save through one interface, `Store`, and don't know what is behind it:

```ts
await store.list('income_rule');                    // typed objects
await store.save([
  { kind: 'income_rule', id, fields: { amount } },  // several objects, all or none
  { kind: 'income_rule', id: other, deleted: true },
]);
```

- `LocalStore` keeps everything on the device. It is the only code that writes to the database.
- `SyncedStore` is a `LocalStore` that also syncs. It doesn't write to both sides at once: a save goes to the device and waits there to be sent. There is no store that saves straight to the server, because the screen would then depend on the network.
- **`KINDS` in `packages/core/src/objects.ts` lists every kind of object and its fields.** The TypeScript types, the tables and the checks on synced values all follow from it. To add a field, add it there.
- **There are two layers in the database.** `changes` holds every edit, and is what syncs. Each kind also has a table with its current values as normal columns, for reading. Both are written in the same transaction.
- **The object tables can always be made again from the changes.** So a new field needs no migration: when `KINDS` differs from what the tables were built with, they are rebuilt when the app opens.
- `changes` itself does need migrations, on the device and on the server. Both keep a list of numbered steps and never edit an old one. Both refuse to open a file from a newer version.
- A value from a newer app version that this one doesn't know, or that has the wrong shape, is kept in `changes` and synced, but not shown.

- SQLite on phones and in the browser.
- **The browser is the riskiest part.** Expo's SQLite works there as of version 58. It needs WebAssembly. It needs special response headers only for its synchronous calls, which we don't use, so the server doesn't send them.
- **One browser tab has the database open.** The browser gives the files to one tab at a time, and Expo keeps them until that tab closes. The tabs agree on an owner with a browser lock, the others send it their requests, and the next tab takes over when the owner closes. See `data/connect.web.ts`.
- The web app opens offline because a service worker keeps a copy of its files.
- **In a browser, storage works only on `https://` and `localhost`.** So the web app can't be used from a plain `http://` address on the home network.
- Browsers may delete local data. Safari can do so after about a week without a visit. Ask for persistent storage, warn people who use "Only on this device" in a browser, and offer backups.
- Create ids on the device (UUIDv7), so items can be made offline.

## Sync

One way to save, always:

1. Write the changes and the object tables in the same transaction. A change without a `seq` is in the queue. The screen updates.
2. If a server is configured and reachable, send the queue. Otherwise it waits.
3. Then fetch every change after the last number this device has seen.

A change is one field of one item:

```
id          UUIDv7, created on the device
editId      the same for all changes that were saved together
entity      "income_rule"
entityId    UUIDv7
field       "amount"
value       JSON
editedAt    when the user made the change
deviceId
seq         given by the server, always increasing for the account
```

- **What was saved together arrives together.** Changes with the same `editId` are never split over two requests or two pages, and a device saves each page in one transaction. So another device never shows a part of an edit. An edit can have at most 500 changes, which is also the most in one request.
- That covers arriving, not conflicts. If two devices change the same objects offline, each field is still decided on its own, as below.
- **Sending is safe to repeat.** The server ignores a change id it already has.
- **Fetching** is "everything after `seq` N". A change must not become visible after a higher number has already been handed out, so give out numbers inside the write transaction.
- A value can have at most 16 KB. The device refuses larger ones when saving, because the server would refuse them and the queue would be stuck.
- **The server stores changes without knowing every field**, so a new field in the app usually needs no server change. It still checks the size, shape and owner of what it receives.

### Conflicts

- The server holds the merged result and is the source of truth for it, but **its value does not win automatically**. That would throw away offline work.
- Different fields changed: keep both.
- Same field changed: the newer `editedAt` wins. Break a tie by change id, so every device gets the same answer.
- Treat an `editedAt` in the future as the time the server received it, because device clocks can be wrong.
- An edit always gets a time after the value it replaces, even if the device's clock is behind. Otherwise, a change the user has just made could lose to the value they saw on the screen.
- Keep the older value in the history, so it can be restored.
- **Deleting** marks an item as deleted. A deleted item stays deleted, even if another device edited it offline. It can be restored by the user.
- **Some values belong together and sync as one field:** an amount with its kind and formula, a schedule, the AutoInvest split, and money with its currency.
- Order lists with a sortable position on each item, not by syncing a whole list.

### Never synced

- Totals and anything else that can be calculated.
- Data from Trading 212 and Fakturoid is fetched by the server when there is one, saved there and read-only for devices.
- App lock and hidden amounts belong to one device.

## Server

- Sign-in, sync, and calls to Trading 212 and Fakturoid. Small on purpose.
- **One SQLite file per user**, plus one for accounts. Backing up means copying a folder, with SQLite's own backup command, not a plain copy while running.
- Self-hosting is one program and one data folder. Also provide a Docker image.
- The web app and server share one address, so the browser has no cross-site problems.
- Passwords hashed with Argon2id. Sessions in secure, HTTP-only cookies on the web, and in the phone's secure storage in the apps. Limit sign-in attempts.
- Access keys for outside services are encrypted in the database with a key kept outside it. The app can never read them back.

Without a server, the phone and desktop apps can call the services directly and keep the keys in secure storage. A browser may be blocked from doing so. Test this early.

## Outside services

Check the current official documentation before building either one.

**Trading 212, public API**

- Used: account summary (including currency), positions, and order and dividend history.
- Each address has its own rate limit. A refresh in the design uses 4 requests. Respect the limits and show when the next refresh is possible.
- Not available: AutoInvest settings and past prices.
- Ask for a read-only key.

**Fakturoid**

- Used: clients, invoices, creating an invoice.
- The plans considered allow 1 500 requests a month. Make the limit a setting, and count every request in the app.
- Create an invoice only after confirmation. If the answer is lost, look for the invoice before offering to try again.

## Code in `reference/`

Starting point for `packages/core`. Read it, then port it with real tests.

- `formula.ts`: the formula language.
- `taxes.ts`: running a tax setup over a year, and the three templates.
- `returns.ts`: projected value, monthly amount needed, and optionally the yearly return of real purchases.
- `model.ts`: a data model sketch. It has no sync fields yet.
- `*.check.ts`: checks with expected results. Run with `npx tsx reference/taxes.check.ts`.

These calculate in decimals and round to whole haléře at the end. Keep money as integers everywhere else.
