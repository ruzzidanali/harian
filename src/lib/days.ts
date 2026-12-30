/** Sums with dates written as 2027-01-05. */
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export const addDays = (day: string, n: number) => iso(new Date(utc(day).getTime() + n * 86_400_000));
export const endOfMonth = (day: string) => {
  const d = utc(day);
  return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
};
/** For the first of a month only, so there is no short-month surprise. */
export const addMonths = (first: string, n: number) => {
  const d = utc(first);
  return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)));
};
export const startOfMonth = (day: string) => `${day.slice(0, 7)}-01`;
/** Weeks start on Monday. */
export const startOfWeek = (day: string) => addDays(day, -((utc(day).getUTCDay() + 6) % 7));
