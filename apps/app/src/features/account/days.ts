/** "today at 9:12" */
export function momentOf(time: number, now: number): string {
  const at = new Date(time);
  return `${dayOf(time, now)} at ${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')}`;
}

/** "today", "yesterday", "on 3 December", or "on 3 December 2025" in another year. For the middle of a sentence. */
export function dayOf(time: number, now: number): string {
  const [day, today, yesterday] = [new Date(time), new Date(now), new Date(now)];
  yesterday.setDate(today.getDate() - 1);
  if (day.toDateString() === today.toDateString()) return 'today';
  if (day.toDateString() === yesterday.toDateString()) return 'yesterday';
  const year = day.getFullYear() === today.getFullYear() ? undefined : 'numeric';
  return `on ${day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year })}`;
}
