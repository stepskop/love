# What Love does

All names and amounts in the screens are examples, except where `next-steps.md` says otherwise.

## Main ideas

- **Free money** is what is left after taxes, expenses and investing. It adds up month by month and is the main number of the app.
- **A month is the smallest unit** for plans and charts. Exact days exist only for due dates.
- **Two amounts for income.** What is *on the invoice* and what *reaches the bank* can differ. Office rental, for example, is invoiced but never arrives.
- **Reading first, editing second.** Screens show values as text, and a form appears after pressing Edit.
- **What can be changed looks the same everywhere.** On a wide screen its line ends with “Edit”, on the phone with an arrow, and the whole line can be pressed. A card with a name has “Edit” beside it. A line without either is only a result.
- **A form opens over the page, never inside a list.** On the phone it is pulled up from the bottom, as wide as the screen and over the bottom bar: a short form is as high as its fields, a longer one nearly fills the screen. On anything wider it is a window in the middle. The cross or the way back is always on the left, the name in the middle, the trash on the right, and Save at the bottom. The owner chose this in December 2026.
- **A form opens only when something is pressed, and closes after saving.** The cross, the way back, Escape, pressing outside and pulling it down close it too, and ask first when something isn't saved. The line that was saved says “Saved” for a few seconds. Nothing opens by itself.
- **Unsaved changes are never lost by accident.** Going anywhere else opens a dialog: Save, Discard changes, or Keep editing. What can't be saved stays open and says why. Closing the browser tab shows the browser's own question.
- **Plans are never overwritten by real data.** A difference is shown to the user and never applied without asking.

## Navigation

- Desktop: a tile for each of Overview, Incomes, Taxes, Expenses and Investments, on top of every page. It stays there while the page scrolls, and shrinks by itself into one slim bar, so the page keeps its room. The tiles stay as wide as the page there and only get lower, with the numbers beside the names when all of them fit (chosen in January 2027). Near the top of the page it grows back. A page opened from it always starts at its top, and pressing the current place goes back up. The owner chose this in December 2026. On a tablet it scrolls away with the page. Settings is a round button above it, and so is Server, for the admin in a browser. Neither has a background until it is the current page.
- Desktop app on Windows: the window has no title bar of its own. The row with the logo and Settings is the title bar, from edge to edge, with minimize, maximize and close in the corner, and the tiles move up into it when the page scrolls. A narrow window has the logo and the three buttons over the page. The buttons stay over an open form. The owner chose this in January 2027.
- Mac app: the same single row, with the Mac's own buttons at its left, before the logo. The empty strip over the navigation is gone. Pulling the row moves the window, and a double click makes it bigger. The owner chose this in January 2027.
- Tiles show the number that matters most: free money at the end of this month (or of the first planned one), what regular expenses cost a month, and what the portfolio is worth. A tile has no number until there is something to count.
- Phone: bottom tabs Overview, Incomes, Expenses, Investments and Taxes. Only the open one has its name. Settings is an icon in the top right corner of every page, and the background of the current tab moves to it when it opens. The owner chose this in January 2027, instead of a menu.
- Phone: Server, for the admin in a browser, opens from Settings. A page that opened from another one has an arrow back beside its title.
- Phone: the title and Settings stay at the top while the page scrolls behind them. It is blurred there, and the blur ends softly, without a line. The title keeps its size. The owner chose this in January 2027, only for phones: computers have a plain bar.
- Invoices isn't in the navigation until it is released.

## Opening the app

- The logo is in the middle of an empty page for at least 0.6 s, because anything shorter is only a flash. When the data is ready, the page fades in. On a computer the logo moves to its place at the top left, and on the phone it fades out. A narrow window on Windows has the logo at the top too, so it moves there. The owner chose this in January 2027.
- It is there only at the start, in browsers too. If it takes more than a second, “Still opening your data…” is under the logo. An error is there as well, with “Try again”.
- The launch screen of the phone has the same logo in the same place.
- On a device with a server, the app starts with the last known portfolio and exchange rate, and updates them when the server answers.

## Overview

- Free money at the end of the chosen month, the lowest point in the range, and total invested with its growth.
- The chosen month or year is the title of the page, and the main number says "at the end of the month". It starts with the current month, or the first one of the plan.
- Range: a small line under the chart, from the past to the future: −1Y (the last 12 months), the planned year, +6M, +1Y, +5Y, +10Y, and a calendar button for custom from and to. Those are on the line of the ranges on a wide screen, and replace it on the phone, with a cross to go back. **+10Y is only on a computer**, because it is too much for the phone. The owner chose this in December 2026. Ranges of 19 months or more are grouped by year.
- The current month has a dot under it.
- Chart of money in above the line (reaches your bank, on the invoice only, postponed) and out below it (taxes and regular expenses, one-time expenses, investing, savings). Money taken out of savings is above the line. A correction is on the side where it belongs. On a wide screen, free money is written under each column. On the phone, all columns fit without scrolling, and a finger can slide over them to change the month.
- Months after the planned year are a **projection** that repeats regular income, taxes, expenses, investing and savings. It is only drawn paler. A line above the chart says so on a wide screen, and the month’s result says “Projected from your regular plan”. When a range has more than one year, January has the name of its year.
- Picking a month or year shows where its money goes: postponed, only on the invoice, reaches the bank, taxes and regular expenses, one-time expenses, investing, savings, the correction, and what is added to free money. Each line has its color from the chart and an explanation, so **the list is also the legend**. It is beside the chart on a wide screen, and under it in the same card on the phone. The owner chose this in December 2026.
- On a wide screen, **pointing at a month or year shows it until the mouse leaves**, and a click keeps it. The blue background stays on the clicked one.
- **Nothing moves when the month changes.** The same is true for the range, also a projection and own months. The list of where money goes has **only the lines that the chart has** in that month or year, and an override of investing with its link. It is always as tall as with everything the person uses, and the space is above the correction, so **the correction and the total never move**. The owner chose this in January 2027. The card of one-time expenses always has room for three. So no message may appear above or between them: it takes the place of a line that is already there. The owner asked for it in December 2026.
- **One-time expenses** of the chosen month or year have their own card: the total, in the color of a loss when it isn't 0, and a bar against **what is left**. Left is what reaches the bank − taxes − regular expenses − investing − savings. The list has the biggest first. Pressing one opens it, and a new one is added from there. One that repeats until a month counts here in each month it is paid. Three are shown, and "View N more" leads to Expenses. The owner chose this in January 2027.
- Warnings: free money below zero ("Your free money runs out in April. Cut expenses or pause investing."), in place of the line above the chart, or "Below 0 from Apr" under the lowest point on the phone, and a line under the month's result when more goes out than comes in.
- **Before there is anything to show, the page has three steps:** what you have now, what you earn and what you spend. The first one has to be filled in before the others, because free money would only be a difference without it. 0 is fine. It is what the person had on the first day of the current month. With it and an income or an expense, “See the Overview” leads on, and next time the Overview is there at once. An older account that never said what it has got 0 on 1 January 2027 with the update, so it isn’t asked. The owner chose this in January 2027.
- **A correction** is for a month that didn't go as planned. It is the last line of where the money goes, and is always there: “None yet” with “Set”, or what it is with “Edit”. There is one for each month, and it is one of two things:
   - *Set free money* is the amount at the end of the month. Later months count from it. This is also how someone changes what they had at the start.
   - *Spent more or less* is added to the plan, and stays when the plan changes.
   - The difference from the plan is its own amount and has its own color in the chart. Before it is saved, the form says what the month ends with.
   - Corrections change only free money, never taxes, the yearly limit or the averages on Expenses. Months ahead can be corrected too.
- **Earlier months can be added at any time.** Every list of months goes ten years back. Months before the first known amount are counted back from it, and the page says so. A correction there with *Spent more or less* changes the months before it, because the amount after it is what is known.
- Minus and plus count from the current month, which is in both. Before the planned year starts, plus counts from its January. A year that the range has only a part of says so: “Sep to Dec 2027”. The lowest point is always a month, also in ranges grouped by year.
- **Investing** is the monthly amount of the invest plan at the last known exchange rate, the same one for every month. It counts from its first month to the goal date, and overrides change it. A month with an override says so, with a link to edit it. Without a rate it isn't counted, and the screen says so.
- **Total invested** is what the portfolio could be worth at the end of the chosen month or year, with the average return of the invest plan. Without Trading 212 it starts from the amount that was typed in. Its growth is only what is gained from today on. For months that have passed it is a “–”, because their value isn't known.
- Without taxes, the main number says "After expenses", and a note under the chart says that no taxes are taken off, with a link to set them up.
- Under it: one-time expenses, and the Trading 212 portfolio in the main currency with the exchange rate used. On a wide screen they have two thirds and one third. The owner took away what comes up next, and moved the yearly income limit to Incomes, in January 2027.

- **Savings** are money that is put aside, such as for a car. They are their own amount and never a part of free money. They are a card on the Overview, not a page, so the navigation stays as it is. The owner chose this in January 2027.
   - The card has the total, and the first three with their bar and what is missing to the goal: “72 000 Kč to go, until April 2029”. It is today's amount in every month. The arrow next to the title opens the list of all of them, with “New savings”.
   - Pressing one opens its form. **Putting money in takes it off free money** of that month, and taking it out gives it back. Nobody can take out more than there is. “Set the amount” is for interest or a mistake, and leaves free money as it is.
   - **Earlier payments** are a list behind a row at the bottom of that form, the newest first, with what was set too. Pressing one opens it, to change its amount or month, or to remove it, which can be undone. Free money of those months changes with it. What is put in regularly isn't in the list. Nothing can be changed so that more was taken out in any month than there was. The owner chose this in January 2027.
   - Many people save only a few times a year, so nothing regular is assumed. Money can also be **put in regularly**: monthly, yearly or in chosen months, with a first month and changes of the amount, in the same fields as an expense.
   - It ends when the goal is reached, in a chosen month, or never. The last payment before the goal is only what is missing. It doesn't start again when money is taken out later.
   - Another goal, and stopping the regular payments, never change what was put in until now.
   - The phone says “After everything listed below” under free money, because the whole sentence doesn't fit.

Free money for a month = previous free money + reaches bank − taxes − regular expenses − one-time expenses − investing − savings + correction. What is taken out of savings counts as negative savings.

Taxes that an employer takes are already missing from what reaches the bank, so the line of the bank says how much they are, and they aren't under taxes.

## Incomes

- Several **incomes** (clients or jobs), each with any number of items.
- An item has a name, an amount, how often it repeats (monthly, quarterly, in chosen months of every year, once), the months **from** and **to**, and "Reaches my bank account".
- **An amount can change from a month on**, such as after a raise: 95 000 Kč from January and 105 000 Kč from July. Each amount is valid until the next one starts, so the months before a raise stay as they were. A lower bonus in one quarter is entered the same way.
- The months of an item are those of its **invoice**. Each income says when the **money arrives**: the same month, the next one, or two months later. Free money, taxes and the yearly limit use the month the money arrives, so an invoice from December that is paid in January belongs to the new year. What is invoiced in a year counts by the invoice.
- **All amounts are kept**, because earlier years are calculated from them. The form shows the current and later ones, and folds the rest.
- Deductions are items with a negative amount, such as an unpaid week.
- Quarterly means January, April, July and October in the design. The data model allows any first month.
- **Income has no formulas**, although the design shows them. The owner chose plain amounts with a from and to instead (December 2026).
- **The months of a year are on top, and the plan of regular income is under them,** as on Expenses. The owner asked in January 2027 what happens to one-time income after it arrives, because it stayed in the list forever. Now everything shows only where it still matters:
  - The chart has what **reaches the bank** in each month, after postponing: regular, one-time in a paler shade, and postponed as the same dashed outline as on the Overview, in the month for which it was planned. A deduction only makes the column lower.
  - Under it is the one-time income of the picked month, in the month its **money arrives**, with who pays it and the month of its invoice if that is another one. What is only on the invoice is there too, but not counted. “Add one-time pay or deduction” asks who pays it, and starts in the picked month. After saving, the month in which the money arrives is shown.
  - **Who pays you** is in a box of its own beside the chart, and under it on the phone: each income's share of the year, what reaches the bank, what is invoiced, what stays on the invoice, and what is invoiced in one year and paid in another, so that the numbers add up. All of it is after postponing.
  - **The plan** has a card for each income with its regular pay as it is in the picked month, and what it is a month on average. A quarterly bonus counts as a third. Pay that ended isn't there, and neither is an income with nothing more to come. Both are there again in an earlier month.
- Income is one-time only when it comes once. Unlike an expense, it can't repeat until a month.
- The **yearly income limit** of the taxes in use is at the bottom, for the planned year, with a bar and a link to postpone income.
- A 12-month preview shows when the item is invoiced and how much, and a second one when it reaches the bank, if that is a later month.

## Invoices

**Coming later.** The owner decided in December 2026 to release without it. Until then the screen isn't in the app. This is the plan for it.

- List with filters All, Unpaid, Overdue, Paid. Two amounts per invoice: on the invoice, and reaches the bank.
- Totals for waiting and overdue. The count of Fakturoid requests this month and when the data was last refreshed.
- **New invoice** is filled in from that month's income for the chosen client, and can be changed: client, issue date, due date, items with "Reaches my bank".
- Issuing asks for confirmation first, then creates the invoice in Fakturoid.
- An invoice item can exist only on the invoice, without being income that arrives.

## Taxes

- **At first there are no taxes.** It is for people who enter their pay after tax, or don't want taxes in the plan. What is under Incomes then counts as money they keep. "Set up taxes" leads to the presets.
- Income counts towards a tax year by the date it is **paid**, not issued.
- **Yearly income limit** with a bar: counted, postponed, and the limit. Says how much is left or by how much it is over.
- **Postpone income** lists what arrives by month. One line is everything that one client or job pays in that month, because people postpone an invoice, not its items. The last three months and what is postponed are shown, and earlier ones are behind "Show earlier months". The owner chose this in January 2027.
  - A tick moves the whole invoice to next January and is saved at once. Another one brings it back. A dash in the box means that only a part is postponed, and a tick then moves the rest to the same month.
  - Deductions move with the whole invoice, because the client pays it as one amount. An invoice with only deductions isn't listed.
  - The line opens a form: which items, how much of each, and the month in which they are paid. It shows what the year is against the limit before saving.
  - Only amounts paid in the next year leave this year's total. The original income isn't changed, so this can always be undone. All of an item stays all of it when its amount changes later.
- **Each tax says when it is paid next**, such as "Every month, next on 20 January". There is no separate list of payments, because it only repeated the amounts.

### One way to be taxed at a time

- The Taxes page has **one card with the taxes that are used now**: their name, what they cost a month and in the year, every shared value, every tax, and the yearly income limit. Everything in it can be changed there. There is no list of setups to keep and compare. The owner chose this in December 2026.
- **Taxes are used from a month on**, until other ones start. “New rates from a month” makes a copy that starts later, for the new numbers every January. “Change how you're taxed” opens the presets. Neither changes the months before, which are folded under **Other months** and can still be corrected.
- Name, limit and start are one form, "Edit taxes". Removing the taxes gives their months back to the ones before them.
- Taxes that no month uses any more are removed. Undo brings them back.
- On a wide screen, what is kept in the year and where the income goes are beside the card.
- A tax has a name, a fixed amount or a formula, a period (every month or once a year), and "Taken before I'm paid" for jobs where the employer pays it.
- `income` means that month's income in a monthly tax and the whole year's in a yearly one. `income_year` is always the whole year.
- **Shared values** are named formulas worked out first, such as `profit = income * 40%`. Later formulas can also use the results of earlier ones by name. They run in order, so they can't form a loop.
- Yearly taxes are paid in the following year.
- A formula with a mistake can't be saved, also when it only fails without income. Renaming a shared value renames it in every formula.
- Every tax has a day when it is paid. A yearly one also has the month of the next year.
- HPP and DPP must be possible with the same rules, without new code.
- In the code and the data, one set of taxes is still called a *tax setup*. No screen uses that word.

### Presets

- Taxes that come with Love, in a list grouped by country: Paušální daň, Paušální výdaje and Employee for the Czech Republic. After them, “Your own rules” starts from nothing, and “No taxes” stops counting them. The list marks the one in use, by its name.
- Each preset has its own page. It says who it is for, what every percentage, limit and date means with a link to its source, what it leaves out, and what would be left of the user's income.
- **Using a preset makes a copy of it.** A later version of Love never changes it.
- The numbers in the presets are for 2027 and were checked in December 2026. `taxes.md` has the sources and what is simplified. They change every January, and users can edit all of them.

### Formula language

Numbers, percents (`15%`), `+ - * /`, brackets, `>= <= > <`, and `min`, `max`, `round`, `if(test, then, else)`. Only taxes use it. Errors are plain sentences, such as "Unknown name: salary". See `packages/core/src/formula.ts`.

## Expenses

- **Two categories.** Regular expenses go on without an end: every month, every year, or in chosen months of every year. They are in groups: Home, Everyday and Extras. One-time expenses are paid once, or repeat until a month that has to be chosen, and have no group. So gifts every December are regular. The owner chose this in January 2027.
- A regular expense can still get an end, such as a subscription that is cancelled, and stays regular. So the category is saved with the expense, and the end doesn't tell it.
- **From, to and changes work as in Incomes**, such as rent that goes up in July. There are no formulas here either. A yearly item is paid in the month of its "from".
- **The months of a year are on top**, as a chart of what is really paid in each, with the one-time part on the regular one. Picking a month shows its sum and its one-time expenses, and a new one is added from there. Arrows go ten years back and ahead. On the phone, the name of the month opens a list of the same years instead, because the owner didn’t want the arrows there. After a one-time expense is saved, the chart shows a month with it. The owner chose the chart in January 2027, over a calendar.
- **The share of each group, and of one-time expenses, in the year** has its own box beside the one of the chart, and under it on the phone.
- **The plan is under it: the regular expenses in the picked month.** One that ended before is gone, and is there again when an earlier month is picked. One that starts later is there too, says from when, and isn't counted.
- The sums of the plan are a month on average: a yearly expense counts as a twelfth, also in the year before its first payment, because that is the time to save for it. The navigation has the same number for the current month, or for the first planned one.
- Nothing moves when the month changes, up to two one-time expenses in it.
- Free to invest or save = average income after tax − average regular expenses − one-time expenses spread over 12 months. It is for the planned year, whatever month is picked. Investing isn't taken off, because this is the money for it. Tax means all taxes for the year, also those paid in the next one, so the money for them isn't spent. Without taxes, all of the income counts, and the screen says so.

## Investments

Until one of these parts is set up, its card has a picture without numbers and a button as wide as the card. On a wide screen the two cards are beside each other, and a single one has its picture on the left.

Two separate parts:

1. **Portfolio, from the Trading 212 API:** value, total return, deposited, dividends, free cash, and the split between holdings with value and return.
   - Everything is in the account's currency, which comes from Trading 212. There is no currency switch here and no price per share.
   - Shares in other currencies are shown by their value in the account's currency.
   - Deposited is without what was withdrawn. The total return is the value without what was deposited. If some of it was in another currency, the return isn't shown.
   - The three largest holdings have their own color, and the others share one. Amounts are in whole units of the currency.
   - It is fetched when connecting, with "Refresh", and by itself while this screen is open: right away when the last update is over 5 minutes old, and then every 5 minutes. A failed one is tried again after 5 minutes. Other screens show the last portfolio. The screen says when that was, how many requests there were this month, and how many in the last refresh. If a refresh fails, the last portfolio stays. The button is only an icon, which turns while it works.
2. **Invest plan, typed in by the user:** amount per month, day (1 to 28), first month, goal, goal date (picked in a calendar), and instruments with a split that must add up to 100% before saving.
   - The owner named it “Invest plan” in December 2026, and wanted it to work without Trading 212. Before, it was “AutoInvest”, and the code still says so. The API does not give the AutoInvest settings of Trading 212, so the app never claims to read them.
   - A new one starts with the three largest holdings and their returns, and nothing else is filled in.
   - An instrument is added from the portfolio, by searching Yahoo Finance for a name, ticker or ISIN, or by typing its name and return.
   - **With Trading 212 connected,** the projection starts at the portfolio's value, and a new plan is in the account's currency.
   - **Without it,** a new plan is in Kč, and the user types what is invested already. After that day it is an estimate: it grows with the plan, as if every payment was made. The form shows the estimate, and saving it starts from that day again.
   - **When Trading 212 is connected later,** the plan stays in Kč and starts at the portfolio's value at the last exchange rate. The typed amount isn't used then, but is kept for when it is disconnected. Only if there is no rate between the two currencies, the plan has to be typed in again.
   - Without Trading 212, its returns are updated when Investments is opened, at most once a month for each instrument. A Refresh button appears only if that fails.
   - **Nothing is counted as invested before the first month.** A new plan starts in the current month. An older one without a first month counts from the first known amount of free money, or from January of the planned year if that is earlier. The owner chose this in December 2026, over counting the real deposits from Trading 212.
   - **An override** is another amount in some months, or a pause. It has a first month and a last one, or no end. If two share a month, the one that starts later is used, so two can't start in the same month. It also counts before the first month. Before it is saved, it shows how free money and the projected value change.
   - It is **not** built around Trading 212 pies. That idea was dropped.

**Projection:** today's value grows at the average yearly return of the split, with a payment on the chosen day every month until the goal date.

- Average return = each instrument's 5-year yearly return, weighted by its split. The design caps it at 20%.
- Shown beside it: a range like the S&P 500 long term (7.5% to 11.2% a year), and the value with no growth.
- Status: on track, close (at least 90% of the goal), or behind by how much. Also the monthly amount needed, which with overrides is for the months without one, and the result at only 7.5% a year.
- Always state that past returns don't predict future ones, and that inflation and tax are not included.
- It is calculated with the exact dates, and shown in thousands. The amount needed is rounded up to 10, or 100 for Kč.
- **5-year returns are calculated from Yahoo Finance prices,** which the owner chose in December 2026. They are the average for one year, in the currency of the plan and with dividends, for the 5 years to the end of the last whole month. So they change once a month.
- A typed return always wins, and says "Typed by you". The form offers the calculated one again.
- An instrument with less than 5 years of prices, or with none, needs a typed return. It is never calculated from a shorter time.
- If Yahoo Finance doesn't answer, the last returns stay and the page says until when they are.

## Settings, start and sign-in

- **First start:** "Only on this device" or "On this device and a server". This can be changed later. Then it asks about the app lock. In a browser there is no choice: the data is on the server that the page comes from.
- **Connect to a server:** "Hosted for you" or "My own server" with an address. Require `https://`, except for addresses on the home network, which only work at home. Sign in or create an account with a password of at least 12 characters.
- **Sign-in in a browser:** no choice of a server and nothing to go back to, only "Sign in" or "Create an account".
- **Who can create an account:** the first person on a server, and after that only people with an invite. The person who runs it can open it to everyone. The first person is its admin, see “Server”.
- **A forgotten password:** the admin sets a new one on the page Server. For the admin's own, there is a command on the server. That signs out every device.
- **When a session ends while the app is open,** the sign-in covers the app, and what was typed is still there after it.
- **First sync, when both sides have data:** combine both (default), use the server's data, or use this device's data. Save a backup of the device first, which Settings can restore. If only one side has data, nothing is asked. Connecting again to the same account also asks nothing.
- **Data:** sync status, sync now, disconnect. A browser shows whether it is connected, who is signed in, and "Sign out".
- **Backup:** one file with everything that was typed in, also what was replaced or deleted. Connected apps aren't in it: not their keys, and not what was fetched. On the same account they stay connected, and on another one they have to be connected again. Restoring it replaces everything in the account that is signed in, so it can also move the data to another account, server or computer. It asks first. On a device that syncs, it also replaces the data on the server and the other devices.
- **Delete data** always asks first.
   - On a device without a server it deletes everything: what was typed in, connected apps with their keys, and the backup from before connecting. It offers to save a backup first. Then the app starts from the beginning, with "Where should your data live?".
   - On a device that syncs it first asks where: only from this device, only from the server, or from both.
      - *This device:* the server keeps everything, and the app starts from the beginning. If some changes weren't sent yet, it says how many and offers to sync first.
      - *The server:* this device gets what is new, keeps its copy and stops syncing. If it can't get everything, nothing is deleted.
      - *Both:* it offers to save a backup first. The server goes first, so without a connection nothing is deleted.
   - In a browser there is only the server. It offers to save a backup first, because the server can have the only copy.
   - Deleting on the server needs the password. It deletes everything in the account and the connected apps with their keys, and signs out everywhere. The account stays, also as the admin. Other devices keep their copies, and one that signs in again puts its copy back.
   - The look stays.
- **Appearance:** System, Light or Dark, and eleven accent colors. Blue is the default. It changes at once and is remembered on each device, not synced.
- **Connected apps:** Trading 212 and Fakturoid, connect and disconnect. Connecting tries the key first and keeps it only if it works. Disconnecting asks, and forgets the key and what was fetched. Fakturoid is listed once it is built.
- **App lock:** hides the app until the person proves who they are. Only on phones and in the desktop app, because in a browser signing out does that. It is off until it is turned on, and belongs to one device.
   - *Unlock with:* the device's own lock, such as Face ID or the passcode (default), its fingerprint or face or a four-digit PIN for Love, or only the PIN. Linux, and devices without a passcode, only have the PIN.
   - *Lock again:* phones after another app was in front for a minute, computers after 15 minutes without use. This can be changed, also to “Only when Love starts”. What was typed in an open form is still there after unlocking.
   - *Setup:* asked once on each device, after “Where should your data live?” or the first sync.
   - *After five wrong PINs* the next one has to wait a minute, then 5, 15 and 60 minutes. Nothing is deleted.
   - *Forgotten PIN:* sign in to the server again, or use the passcode or password of the device. Without any of them, everything on the device has to be deleted, and a backup restored.
   - Turning it off, or changing how it unlocks, first asks to unlock.
   - On phones, the lock and the list of open apps show a blurred picture with made-up numbers, never the real ones. On Android, the list shows an empty card once another app was in front. Before that, Android shows the app itself. Computers have a plain page.
   - It is honest about what it does: it hides the numbers, and doesn't encrypt them.
- **General:** main currency, used on the Overview.

## Server

Only for the admin, who is the first person with an account on the server, and only in a browser. The apps for the phone and desktop don't have it.

- **Users:** everyone's email and when they last used Love, correct to an hour. The admin sees nothing of what others saved.
- **Add a user** with an email and a password. Love can suggest one, and shows it, because the admin has to pass it on.
- **A new password** signs that person out everywhere. The admin who changes their own stays signed in only where they are.
- **Deleting a user** asks first, deletes their data on the server too, and can't be undone. What is on their phone stays there. The admin can't delete themselves.
- **Invites:** a link that works once, for 7 days, for one email or for anyone who has it. The admin sends it, because Love can't send emails, and can look at it again until it is used. Removing one has Undo.
- **Whoever opens the link** creates an account with their own password. With an invite for one email, no other can be used. A link that was used, removed or is too old says so. Someone who is signed in is told to sign out first.
- Saving here does something for someone else, so leaving a form only asks whether to discard what was typed.

## Home screen widgets, later

Free money, portfolio, and coming up. The app passes them finished numbers. They show when the data was last updated, and amounts can be hidden, by default on the lock screen.
