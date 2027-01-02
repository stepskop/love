Money in above the line, money out below it, one column per month.

- Order from the line up: reaches the bank, only on the invoice, postponed. Down: taxes and regular expenses, one-time, investing.
- Pieces are 2px apart with 4px corners. The line is `control-edge`.
- The picked month has an `accent-tint` background and its name in an `ink` pill. Free money at the end of the month is written under it.
- The current month has a small `accent` dot under it.
- **Without data** the chart keeps its height, its line and the names of the months in `ink-muted`. Where the bars would be, it says “Nothing to show yet” and why. The amounts above it are a “–”. Nothing moves when the range changes.
- The time range is under the chart, as RangePills.
- A projection is only paler, at 55%. No label and no other background. When there is more than one year, January has the name of its year: “2028”, or “’28” on the phone.
- There is no gap between months for the mouse: each column reaches 1px over the one before.
- A month is the smallest unit. No smooth curves between months.
- Money that is only on the invoice is striped and postponed income is dashed, so neither depends on color alone.
- With the yellow accent, one-time expenses use `accent-yellow-once` instead of `chart-once`, because amber is too close.
- Reaches the bank is the accent, investing its paler shade. Taxes and expenses always sit between them, so the two shades never touch.
- Motion: the picked month’s highlight slides, bars grow or shrink into a new range, and amounts count. See Motion.
