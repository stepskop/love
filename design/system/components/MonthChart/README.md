Money in above the line, money out below it, one column per month.

- Order from the line up: reaches the bank, only on the invoice, postponed. Down: taxes and regular expenses, one-time, investing, savings. Money taken out of savings is above the line, over the income. A correction is the last one on its side, in `ink`, and at least 6px high.
- Pieces are 2px apart with 4px corners. The line is `control-edge`.
- The picked month has an `accent-tint` background and its name in an `ink` pill. Free money at the end of the month is written under it.
- The current month has a small `accent` dot under it.
- Every month of a range is there, also before the first one with anything in it. Nothing moves when the range changes.
- The time range is under the chart, as RangePills.
- A projection is only paler, at 55%. No label and no other background. When there is more than one year, January has the name of its year: “2028”, or “’28” on the phone.
- There is no gap between months for the mouse: each column reaches 1px over the one before.
- A month is the smallest unit. No smooth curves between months.
- Money that is only on the invoice is striped and postponed income is dashed, so neither depends on color alone.
- With the yellow accent, one-time expenses use `accent-yellow-once` instead of `chart-once`, because amber is too close.
- With the green accent, savings use `accent-green-savings` instead of `chart-savings`, because both are green.
- Reaches the bank is the accent, investing its paler shade. Taxes and expenses always sit between them, so the two shades never touch.
- Motion: the picked month’s highlight slides, bars grow or shrink into a new range, and amounts count. See Motion.
