/** Noon, so that no time zone or daylight saving moves it to another day. */
export function toDate(date: string): Date {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

const digits = (number: number, length: number) => String(number).padStart(length, '0');
export const fromDate = (date: Date) => `${digits(date.getFullYear(), 4)}-${digits(date.getMonth() + 1, 2)}-${digits(date.getDate(), 2)}`;
