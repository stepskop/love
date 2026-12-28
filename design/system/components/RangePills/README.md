The time range of a chart, in one small line under it.

- The order is a line of time: minus goes back from the current month, then the planned year, then plus goes ahead. The `calendar` button at the end opens From and To.
- Exactly one is on, with an `ink` pill. The others have no background, so the chart stays the loudest.
- The pill is 36px high and the area to press 44px. On the phone they share the whole line, so at most six fit: +10Y is only on a computer.
- The labels are short, so each needs an `aria-label` in words, such as "Next 6 months".
- To filter a list, use FilterPills.
- Classes: `f-range`, with `aria-pressed` on the buttons and a `span` in each.
