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
  return `on ${dateOf(time, now)}`;
}

/** "3 December", or "3 December 2025" in another year. */
export function dateOf(time: number, now: number): string {
  const day = new Date(time);
  const year = day.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric';
  return day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year });
}
