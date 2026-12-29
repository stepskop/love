# Love

A personal finance app. "Love" is Czech slang for money (lo-ve). It plans income, invoices, taxes, expenses and investing, and answers one question first: **how much free money will I have?**

One user per account. The phone and desktop apps work fully offline, and can optionally sync through a server that is either self-hosted or hosted for the user. In a browser, Love works online through that server.

## Read these

- `docs/product.md`: what every screen does, and the money rules. Read before touching a feature.
- `docs/architecture.md`: stack, repo layout, sync, server, and which decisions are final.
- `docs/next-steps.md`: what to build now, and the open questions.
- `design/system/README.md`: look, wording and components. `design/system/tokens.json` holds every color, size and space.
- `design/screens/*.png`: every screen, desktop and phone, light and `-dark`.
- `docs/taxes.md`: where the Czech tax numbers come from, and what is simplified. Check them every year.
- `packages/connections/`: outside services, such as Trading 212. Used by the server and by phones without one.
- `reference/`: the code that `packages/core` started from. No longer up to date.

## Stack

- **App:** TypeScript, React Native, Expo. One codebase for iOS, Android and web. SQLite on the phone and desktop, nothing in the browser.
- **Desktop:** the web build in Tauri, in `apps/desktop`.
- **Server:** TypeScript, Node, Fastify and Postgres. It shares `packages/core` with the app, and also serves the web build.
- **Between them:** `api/openapi.yaml`, which generates the types for both.

## Rules that must not be broken

1. **Money is an integer in the smallest unit** (haléře, cents) with its currency. Never store or add money as a float. Round once, at the end of a calculation.
2. **On phones and desktop, every change is saved on the device first**, then queued for sync. There is one way to save, online or offline, and the screen never waits for the network. The browser is the only exception: it saves on the server, and says so when that fails. Screens use the same `Store` either way.
3. **Never sync a total.** Totals, taxes and projections are calculated on each device, or in the browser.
4. **`packages/core` is plain TypeScript.** No React, no database, no network, no current date read inside it: pass the date in. It returns finished numbers, so screens and home screen widgets can both use them.
5. **Issuing an invoice in Fakturoid is online only.** Never queue it or retry it automatically, because it could be issued twice.
6. **Outside services are called only when the user presses Refresh or issues an invoice, or has Investments open.** That screen refreshes Trading 212 by itself when the last update is over 5 minutes old. Yahoo Finance is asked for prices with those refreshes, at most once a month for each instrument, when Investments is opened without Trading 212, and while the invest plan is edited: for its instruments, and when the user searches. Nothing runs in the background. Count every request, failed ones and extra pages included.
7. **No country-specific tax code.** A tax is a rule with a fixed amount or a formula. Czech setups are templates, which are only data.
8. **No `eval`** for formulas.
9. **Never log or commit** access keys, tokens or real financial data. Trading 212 keys are read-only. Never store a Trading 212 login session.
10. **Profit is always green and loss always red-orange.** The accent color can be changed by the user, so it must never mean good or bad.

## How to write the code

- Take colors, sizes and spacing from the design tokens. Don't type them by hand.
- **Share files by default.** Write one file for all platforms. If the web version is bad, try a small `Platform.OS === 'web'` check. Only if that gets messy add a `.web.tsx` file, and only in `ui/` or `data/`, never for a whole screen.
- **Split layouts by width, not platform.** Screens that differ have `XWide.tsx` and `XNarrow.tsx`, sharing one hook for data and actions.
- Everything that can be tapped is at least 44px high, before the 80% on a computer. Text contrast is at least 4.5:1. Meaning never depends on color alone.
- Wording: plain English, sentence case. Buttons say what happens ("Issue in Fakturoid"). Errors say how to fix the problem.
- Test `core` and the sync rules thoroughly. They are where mistakes cost money.
- **Every query on the server filters by the user.** All users share the same tables. All SQL is in `server/src/store.ts`.
- The owner is an experienced TypeScript backend engineer.

## When something is unclear

Look in `docs/`. If it isn't there, or two documents disagree, ask instead of guessing, above all for money, taxes and sync. When a decision changes, update the document in the same commit.
