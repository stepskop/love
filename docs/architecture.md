# Architecture

## Decisions

**Decided by the owner**

- Native feel on the phone: React Native, not plain React in a wrapper.
- TypeScript on the server, so that it shares types, rules and calculations with the app. This replaces Go.
- Phones and desktop: offline first, data on the device, server optional (self-hosted or hosted).
- The browser works online only, through the server, and keeps no data.
- Postgres on the server, SQLite on phones and desktop.
- The server may read the data. No end-to-end encryption.
- Outside services are called on request, or while a screen that shows them is open, and counted.
- Shared files by default, with as few platform-specific files as possible.
- How data is saved and synced: a typed `Store` with the current objects, and a synced list of changes underneath.
- The name Love, the final screens and the design system.

**Proposed and not objected to.** Follow these, and raise it if you find a good reason not to:

- Expo, Tauri for desktop, Fastify on the server.
- Our own small sync instead of a ready-made tool, because each account has one user and little data.
- The sync and conflict rules below.

**Considered and dropped, don’t bring back without asking:** Flutter, MongoDB, Go and SQLite on the server, a database in the browser, supporting both Postgres and SQLite on the server, an investments screen built around pies, a currency switch on Investments, reading Trading 212's private API.

## Repository

```
love/
├─ apps/
│  ├─ app/                 Expo: iOS, Android and web
│  │  └─ src/
│  │     ├─ app/           pages and navigation
│  │     ├─ features/      income/, invoices/, taxes/ ...
│  │     ├─ ui/            Button, Field, TabSwitch, Sheet, DataTable
│  │     └─ data/          the Store, SQLite, sync, API
│  └─ desktop/             Tauri, wraps the web build
├─ packages/
│  ├─ core/                objects, conflict rule, formulas, taxes, projections
│  ├─ connections/         outside services such as Trading 212
│  └─ api-client/          generated TypeScript
├─ api/openapi.yaml
├─ tests/                  sync and browser tests, using the real server
├─ scripts/                the commands in package.json
├─ server/src/             main, app (routes), check, store (all SQL), vault (encryption), migrations
├─ compose.yaml            for self-hosting: the server and Postgres
├─ design/                 design system and app icons
└─ docs/
```

- **Two names in the code are older than the ones on the screen.** An income (a client or a job) is a `stream`, and expenses are `spending`, also in the saved data (`income_stream`, `spending_item`). In the code, `expenses` means tax expenses, as in the setup of paušální výdaje. The owner renamed them on the screen in December 2026.
- `ui` and `data` stay inside the app until a second app needs them.
- `pnpm run build` writes `dist/server.cjs`, one file with the server and all its packages, and the web app next to it. `Dockerfile` puts both in an image.
- Wide and narrow layouts are expected for Overview, Income, Invoices, Taxes, Spending and Investments. The other screens can adapt with one layout.

## Look of the app

- `pnpm generate` turns `design/system/tokens.json` and the icons into `apps/app/src/ui/tokens.ts`. Run it after changing the design system. A test fails when it was forgotten.
- Screens take components from `ui/` and styles from `makeStyles`, which passes the theme: colors for light or dark with the chosen accent, and `wide`.
- **`wide` is from 900 px**, where a list fits beside a summary. Narrower windows get the phone layout. The design has no number for this.
- **The wide layout is drawn at 80% of the design's size**, and the phone layout at its full size, set by `SCALE` in `ui/theme.tsx`. Write the sizes from the design: `makeStyles`, `Text`, `Icon` and `Logo` make them smaller. A size that is calculated in a component, such as the height of a bar, needs the `scale` of `useTheme`. On touch screens a height or width of 44 px or more never gets under 44 px. With a mouse it can, down to about 35 px.
- Every weight of a font is its own family, because Android can't pick a weight from one. So use the `type` of `Text`, and never `fontWeight`.
- `/components` shows every component on one page, to look at and to test. On a phone, open `love://components`. No link in the app leads there.
- `Select` and `DateField` are the only components with a web file, because each platform has its own list and calendar. In Chrome and Edge on a computer the list is drawn in the page (`appearance: base-select`, in `ui/theme.tsx`), because their usual one flashes white in dark mode. Firefox and Safari on a computer can't do that yet, so they get `ui/SelectList.tsx`, which looks the same. Once they can, delete it.
- Not there yet: the table and the charts. They come with the first screen that uses them.

## Motion

- The times, the places and the rules are in `design/system/Motion.md`. Moves use Reanimated, and all of them come from `ui/motion.tsx`, except how pages slide, which is in `features/navigation/`. The pull-ups with a form are in `ui/sheet.ts`.
- `Amount` counts by itself. A list whose lines come and go is in a `FoldingList`. A form is in a `Window`.
- Pointing at a month counts the amounts and marks its name, but the blue highlight stays on the picked month. What is beside the main amount has the place it would have beside the longest one of the range, so it doesn't move when the amount gets a digit.
- With less motion set on the device, nothing is animated. `useReducedMotion` says so.
- In a browser, Reanimated moves things from JavaScript, so they stutter while the app is busy. Whole pages and the pull-ups are moved by the browser itself there (`movedOnWeb`, `appearOnWeb`, `movedByBrowser`), and so is the navigation at the top.
- While the app starts, `OpeningProvider` in `features/opening/` shows the logo over it. The logo stays for at least `OPENING_MS`, and as long as anything holds it with `useHold`: the fonts, the store, the numbers of the navigation, or a page with `Waiting` in it. So a page that has no data yet always shows `Waiting`, never its own text. The launch screen of phones is made by `expo-splash-screen` from `app.json`, with the same logo in the same size and place. Changing it needs a new build. Its pictures are `apps/app/assets/launch-*.png`.
- **On phones, places are beside each other** and slide, after a tap in the bar, and in the phone apps also with a finger. The title doesn't slide; it changes at once, when the next page is the current one. Each page has its own color and slides as a whole, with the blur over it, and the title of the current page is over both. On a wide screen the next page is just there. `Screens` is our own navigator, because the tabs of Expo Router hide every page except one. `useSliding` in `features/navigation/sliding.ts` moves them, `Page` has the two parts, and the order is `TABS` in `places.ts`, the same list as the bar. So changing that list changes both.
- The pages beside the current one are drawn in advance on phones, but they aren't focused. Whatever asks a server when a page is opened has to check `useIsFocused`. Something in a page that needs a sideways finger itself, such as the chart, calls `keep` from `SlidingPage`. In a browser, a finger doesn't slide between places.
- Going back with a gesture or the browser's own button plays nothing, because phones have their own animation for it.
- In a browser, a form is gone from the app as soon as it closes, and a copy of it that can't be pressed leaves the screen (`goAwayOnWeb`). The phone apps can't copy it. There the form is saved first, then leaves the screen, and only then closes (`sendAway` in `ui/Window.tsx`). A form makes room for the keyboard with `useKeyboard` and not with `KeyboardAvoidingView`, which changes at once and would make a moving form jump. The list under it is never replaced, so its lines and amounts can move.
- Keep the versions of `react-native-reanimated` and `react-native-worklets` that Expo asks for (`pnpm exec expo install --check` in `apps/app`).

## Navigation

- Expo Router. A file in `src/app/` is an address. It only names the screen, which lives in `features/`. A new screen also has to be listed in its `_layout.tsx`, or it is never shown.
- `Page` is the frame of every screen. On a wide screen it starts with `TopNav`. In a browser that one is `sticky`, and the browser itself moves it between its two sizes (`changedByBrowser`), so it stays smooth while a page is drawn. Every page has its own `TopNav`, and a new one starts as the last one looked. On a tablet it scrolls away with the page. Phones have `TabBar` under the screens, and `SettingsCorner` over them. There is one of each for all pages, and the color of the current place slides between the two. On phones the page scrolls behind its title, with `Glass` from `ui/` between them. Browsers fade that blur with a mask. The apps use `expo-blur`, which can't, so there it gets weaker in steps, which are over each other. A plugin of the app's config takes away the grain that `expo-blur` adds on Android. Android blurs only what is in `BehindGlass`, and before Android 12 only the color is there. `NavigationProvider` has what they share, such as the numbers in the tiles.
- **A form is a screen over its list**: a pull-up that covers the bottom bar on a phone (`phone` in the theme, up to 480px), a window on everything wider, also where the bottom bar is shown. Both are `ui/Window.tsx`, and `FormWindow` adds saving, removing and the question about unsaved changes. It has its own address, `/income/<id>`, so the back button and a reload work, and the list stays under it. The two forms on the Overview have no address, so there the browser's back button leaves the page.
- The browser gets the app in one file (`asyncRoutes: false`). With one file for each screen, a tab that stays open during an update of the server would look for files that are gone.
- `react-native-web` is pinned in the root `package.json` (`overrides`). Expo Router brings a newer copy otherwise, and two copies don't share the theme and the styles.

## Data in the app

Screens read and save through one interface, `Store`, and don't know what is behind it:

```ts
await store.list('income_item');                    // typed objects
await store.save([
  { kind: 'income_item', id, fields: { amount } },  // several objects, all or none
  { kind: 'income_item', id: other, deleted: true },
]);
```

- `LocalStore` keeps everything on the device. It is the only code that writes to the database.
- `SyncedStore` is a `LocalStore` that also syncs. It doesn't write to both sides at once: a save goes to the device and waits there to be sent.
- `RemoteStore` is for the browser. It keeps nothing, and reads and saves through the API.
- **`KINDS` in `packages/core/src/objects.ts` lists every kind of object and its fields.** The TypeScript types, the tables and the checks on synced values all follow from it. To add a field, add it there.
- **There are two layers in the database**, on the device and on the server. `changes` holds every edit, and is what syncs. The current objects are kept next to it, for reading: on the device in one table for each kind, on the server in one table for all kinds, with the fields as JSON. Both are written in the same transaction.
- **The objects can always be made again from the changes.** So a new field needs no migration: when `KINDS` differs from what the objects were built with, they are rebuilt when the app opens or the server starts.
- `changes` itself does need migrations, on the device and on the server. Both keep a list of numbered steps and never edit an old one. Both refuse to open a file from a newer version.
- A value from a newer app version that this one doesn't know, or that has the wrong shape, is kept in `changes` and synced, but not shown.

### Phones

- SQLite.
- Create ids on the device (UUIDv7), so items can be made offline.

### Browser

- Online only. It needs a server, and "Only on this device" isn't offered there.
- A save is done once the server has it. If the connection is lost, what is on the screen stays, the form keeps what was typed, and the status says that nothing can be saved. If only the answer was lost, sending again with the same `editId` doesn't save twice.
- It asks every 10 seconds, and when the tab is shown, whether anything has changed.
- **The chosen appearance stays on each device**, also in the browser, in `localStorage`. It isn't synced, so a phone can be dark and a computer light, and it is known before the data is open. It is the only thing kept in the browser.
- Nothing of the user's data stays in the browser, so tabs need no coordination, and nothing is lost when the browser clears its storage.

### Desktop

- `apps/desktop` is the web build in a Tauri window. `pnpm desktop` builds it into `Love.app`. It runs on Windows too.
- `src/bridge.ts` runs before the page and sets `window.loveDesktop` (`Desktop` in `data/desktop.ts`). With it, `connect.web.ts` keeps the data on the computer, like a phone. The browser tests set a made-up one.
- `src-tauri/src` has what the page can't do: SQLite, the keychain, saving and choosing files, and sending requests.
- **SQLite has one connection for everything,** because a transaction goes over several calls. Tauri's own SQL plugin uses several, so it can't be used. When a page loads, what the last page left open is rolled back.
- **Requests are sent by the app and not by the page.** The server refuses other websites, and so does Trading 212.
- The window shows only the app. Links open in the browser.
- **On Windows the page draws the title bar** (`WindowButtons` and `titleBar.ts` in `ui/`), and `loveDesktop.frame` has what its buttons do. What moves the window has the style `app-region: drag`, which the browser inside the window turns into a real title bar. It looks only at the place and not at what covers it, so nothing else that can be pressed may be in the top 48 px, unless it comes later in the page and has `no-drag`. The menu of window layouts of Windows 11 needs a real window over the maximize button (`src-tauri/src/snap.rs`), which sends the page what the mouse does there. Its size and place are those of the button in `titleBar.ts`, so change both.
- **On the Mac the page goes up under the buttons of the window** (`TitleBarStyle::Overlay` in `main.rs`, and `loveDesktop.underButtons`). macOS draws the buttons. Their place is in `main.rs`, and the room they need is `MAC_BUTTONS` in `titleBar.ts`, so change both. WebKit has no `app-region`, so `bridge.ts` moves the window when the top 48 px are pulled where nothing can be pressed.
- The data is in `~/Library/Application Support/xyz.stepskop.love/love.db`, and the session and keys are in the keychain. Changing the `identifier` in `tauri.conf.json` would lose both.
- The app is signed only for the computer that built it ("ad hoc"). So after a new build, macOS asks for the password of the keychain once. On other Macs, macOS warns until there is a paid Apple developer account.
- The action “Release” (`.github/workflows/release.yml`) makes the files for all systems and the image of the server. It is started by hand, and writes the version into the apps without committing it.

### App lock

- The rules are in `data/lock.ts`. `LockProvider` covers the app, and mounts nothing of it until the setup is answered.
- **It is a screen, not encryption.** `love.db` stays readable for whoever can read the files of the device. Phones encrypt them with the passcode, computers only with FileVault or BitLocker.
- The settings and the wrong tries are in `localStorage`, like the appearance, because they are needed before the data is open. The PIN is in the secure storage, next to the session. It isn't hashed, because all 10 000 PINs can be tried against a hash in a moment.
- **`Owner` asks the system** (`data/owner.ts` with `expo-local-authentication`, `src-tauri/src/owner.rs` with `LAContext` and `UserConsentVerifier`). If the device has no passcode or password any more, its own lock lets everyone in, because only its owner could have removed it.
- The lock is over open forms too (`OverAll` in `ui/`). On an iPhone that needs a window of its own, because a second modal can't be opened from the page.
- While a phone asks for a face, it says that the app isn't in front. That doesn't count as leaving Love.
- The background on phones is a picture (`assets/lock-*.png`), drawn once with made-up numbers.
- Android takes its picture for the list of open apps before the app can cover itself, so `modules/recents` turns that picture off. Before Android 13 this also stops the person's own screenshots. React Native draws nothing while the app is away, so the same module empties the app's windows when another app comes in front. Otherwise the numbers would be seen for a moment before the lock.

## Sync

This is for phones and desktop. One way to save, always:

1. Write the changes and the object tables in the same transaction. A change without a `seq` is in the queue. The screen updates.
2. If a server is configured and reachable, send the queue. Otherwise it waits.
3. Then fetch every change after the last number this device has seen.

A change is one field of one item:

```
id          UUIDv7, created on the device
editId      the same for all changes that were saved together
entity      "income_item"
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
- **The server stores changes without knowing every field**, so an app that is newer than the server can still sync. The browser shows the new field once the server is updated too. The server still checks the size, shape and owner of what it receives.
- **Edits from the browser** become changes on the server, with the same rules and in the same list, so phones receive them like any other.

### Conflicts

- The server holds the merged result and is the source of truth for it, but **its value does not win automatically**. That would throw away offline work.
- Different fields changed: keep both.
- Same field changed: the newer `editedAt` wins. Break a tie by change id, so every device gets the same answer.
- Treat an `editedAt` in the future as the time the server received it, because device clocks can be wrong.
- An edit always gets a time after the value it replaces, even if the device's clock is behind. Otherwise, a change the user has just made could lose to the value they saw on the screen.
- The rule is written twice: in TypeScript in `packages/core/src/changes.ts`, used by the server, and in SQL in `data/tables.ts`, because a phone's first sync would be slow otherwise. A test makes random edits on several devices and in the browser, and checks that all of them end up the same.
- Keep the older value in the history, so it can be restored.
- **Deleting** marks an item as deleted. A deleted item stays deleted, even if another device edited it offline. It can be restored by the user.
- **Some values belong together and sync as one field:** an amount with its later changes, a schedule, everything of the invest plan (`autoInvest` in the code), and money with its currency.
- Order lists with a sortable position on each item, not by syncing a whole list.

### Never synced

- Totals and anything else that can be calculated.
- Data from Trading 212 and Fakturoid is fetched by the server when there is one, saved there and read-only for devices.
- App lock and hidden amounts belong to one device. See “App lock”.

## Server

- Sign-in, sync, and calls to Trading 212 and Fakturoid. Small on purpose.
- **Postgres.** All users share the same tables, so every query filters by the user. All SQL is in `store.ts`. The only exceptions are the few queries for the admin, about accounts and invites. They never read anyone's data.
- `changes` is the only data that can't be made again. `objects` is worked out from it, in the same transaction.
- Saves of one user run one at a time, by locking that user's row. This keeps `seq` in order. Different users don't wait for each other.
- Run one copy of the server. Two copies of the same version would work, but two different versions would build the objects differently.
- **Self-hosting is `docker compose up -d`**, which starts the server and Postgres. Backing up is one `pg_dump` command. Both are in `README.md`.
- **A backup file is the list of changes** as JSON (`love-backup-….json`), so it needs no format of its own. Restoring adds the changes that are missing, and then saves new ones for everything that is different. So nothing is lost from the history, and other devices get it by a normal sync.
- **Connecting a device** fetches everything first, asks, and then changes the device in one transaction. "Use this device's data" is a restore: it saves new changes on top of the server's, so the server never deletes anything.
- A device remembers the account it synced with last. If it connects to that one again, it goes on where it stopped. For any other, every change counts as new.
- **Deleting the data of a device** deletes the keys and the session from the secure storage first, then all rows of the database in one transaction, and then makes a new `LocalStore`. The old one refuses to save, so a sync or refresh that is still running can't bring anything back.
- **Deleting the data on the server** gives the account a new id, in the same transaction. A device remembers the id it synced with, so when it signs in again it knows that nothing of its copy is there, and does a first sync. A device that keeps the only copy sends the number of its last change, and the server deletes nothing if it has a newer one. The counts of requests to outside services move to the new id.
- When the server signs a device out, it keeps working and says so in Settings.
- A value that is `null` was taken away. Only restoring makes one.
- For development and tests, pnpm installs a real Postgres (`embedded-postgres`), so Docker isn't needed.
- The web app and server share one address, so the browser has no cross-site problems.
- Passwords hashed with Argon2id. Sessions in secure, HTTP-only cookies on the web, and in the phone's secure storage in the apps. The database has only a hash of each session, and one that nobody used for 90 days ends.
- After ten wrong passwords for an email, wait 15 minutes. It counts by email and not by address, because behind a proxy everyone can have the same one.
- A browser gets the session only as a cookie, never in the answer, so no script can read it. The apps ask for it with `device: true` and send it as `Authorization: Bearer`.
- Before accounts there was one shared user. The first account takes over its data.
- **The first account is the admin** (`users.admin`, at most one). `/api/v1/admin` answers with 403 for everyone else, and always with the whole list, so the app doesn't ask again. It works on a closed server and with `SIGN_UP=open`.
- **The code of an invite is saved as it is,** unlike sessions, so that the admin can look at the link again. Someone with a copy of the database could use it, but only once, within 7 days, and only for a new, empty account. A removed one is kept until then, for Undo.
- Deleting a user removes all their rows, so a backup of the whole server is the only way back.
- Access keys for outside services are encrypted in the database with a key kept outside it. The app can never read them back. That key is in the file `KEY_FILE`, which the first start makes. Each saved key opens only for its own user and service.

## Connected apps

- **`packages/connections` has everything about outside services**, for the server and for a phone without one. A service says which keys it needs, how to refresh, and what the app may show. To add one, such as Fakturoid, write a `Service` and add it in `services.ts`, `ServiceId` in `api/openapi.yaml`, and its form in the app.
- `Connections` runs one thing at a time for a person, counts every request before it is sent, and saves nothing when a refresh fails. Only the counts by month (in UTC) stay after disconnecting.
- **With a server,** it keeps the keys and asks the services. Devices keep its last answer, so the portfolio is there offline too. When the app starts, it shows that answer first (`last`), and the one from the server when it comes, so the Overview doesn't wait for a server to know the exchange rate.
- **Without a server,** a phone asks the services itself. The keys are in secure storage and the portfolio is in its own database. They are never synced and not in a backup. If the phone connects to a server later, they stay on the phone, and the server needs its own connection.
- **Browsers can't ask Trading 212,** because it refuses requests from other websites. The desktop app sends them itself (`sendOut`), so it needs no server for this.
- A problem with a service is answered with 422, never 401, which would sign the person out of Love.

## Outside services

Check the current official documentation before building either one.

**Trading 212, public API**

- Used: account summary (including currency), positions, and the history of deposits and dividends. A refresh is 4 requests, and more only when the history has several new pages.
- Investments refreshes every 5 minutes while it is on the screen (`useKeptFresh`), so at most about 60 requests an hour, with the rate. It looks first whether another device has refreshed. It stops in the background, and the server never refreshes by itself.
- The history is fetched once. Later refreshes stop at the first entry that is known.
- Each address has its own rate limit. The slowest is one account summary in 5 seconds, so a refresh right after another one does nothing.
- Only real accounts work, not practice ones.
- Checked with a made-up Trading 212 and its published description, not with a real account yet.
- Not available: its AutoInvest settings and past prices.
- Ask for a read-only key.

**Czech National Bank, daily rates**

- One request with each refresh of an account that isn't in Czech koruna. No key. Counted under its own name, `cnb`.
- If it fails, the refresh still works and the last rate stays.
- The rate is saved with the portfolio, not synced on its own.
- Its format comes from descriptions by others, and was not checked with the real address yet.

**Yahoo Finance, past prices**

- The addresses of its own website, without a key: `/v1/finance/search` and `/v8/finance/chart`. They aren't official or documented, so they can change. Checked from a Mac in December 2026, not from a hosted server.
- `Returns` in `packages/connections/src/returns.ts` asks for the monthly prices of each instrument, and of its currency when the account has another one. The return is saved, so each is asked for once a month. Only whole months count.
- A monthly price has the time of the start of its month, but it is the price at the end. The current month comes twice, and isn't used.
- Requests are counted under `yahoo`. It gets symbols and searches, never amounts.
- On the server the returns are in `instrument_returns`, and on a phone without one in its own database. They aren't synced or in a backup. **The invest plan has the return from when it was saved,** for devices that can't get a newer one.
- The symbol of a holding comes from its Trading 212 ticker: `SXR8d_EQ` is `SXR8.DE`. The letters of the exchanges are in `symbolOf`. An unknown one has to be searched for.

**Fakturoid**

- Used: clients, invoices, creating an invoice.
- The plans considered allow 1 500 requests a month. Make the limit a setting, and count every request in the app.
- Create an invoice only after confirmation. If the answer is lost, look for the invoice before offering to try again.

## Calculations in `packages/core`

- `calculatePlan(plan, to)` returns every month from the start of the plan, with free money, and the taxes by due date. `groupByYear` adds the months up for long ranges.
- `calculateTaxYear(plan, year, setup)` is for the yearly limit and for comparing setups.
- `investments.ts` has the projection, the monthly amount needed and the status of the goal.
- **What is saved is never stored**, only calculated by `savings.ts` from three kinds: `savings` with what was there at first, `savings_move` for each time money was put in or taken out, and `savings_plan` for what is put in regularly. Each is its own object, so two devices can both add money and nothing is lost. Removing savings removes only `savings`. The other two don't count without it, and undoing brings all of it back.
- A `savings_plan` keeps the goal from when it was made, in `until`. When another goal would change earlier months, the plan ends and a new one starts in the next month.
- **Formulas work in whole units and in decimals, everything else in integers of the smallest unit.** `toMinor` in `formula.ts` turns one into the other, once.
- A schedule has months and no days. Only taxes and the invest plan have a day.
- **If something can't be calculated, the calculation stops** with an error that says which item to fix. It never leaves the item out, because the total would be wrong without anyone noticing.
- Nothing of this is saved or synced yet. `KINDS` gets the real objects together with the screens.
