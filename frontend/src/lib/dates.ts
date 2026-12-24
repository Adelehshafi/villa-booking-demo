/**
 * Calendar days as plain "YYYY-MM-DD" strings, plus the Jalali calendar.
 *
 * A booking date is a day on a wall calendar, not a moment in time. Building it with
 * `new Date(y, m, d).toISOString()` moves it back one day in Tehran (UTC+03:30), which
 * is a classic cause of "I picked Wednesday and Tuesday was booked". All arithmetic
 * here runs in UTC on whole days, so no time zone can shift a date.
 */

export type IsoDate = string;
export type JalaliDate = { year: number; month: number; day: number };

const DAY_MS = 86_400_000;

const toDayNumber = (iso: IsoDate): number => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
};

const fromDayNumber = (n: number): IsoDate => new Date(n * DAY_MS).toISOString().slice(0, 10);

export const addDays = (iso: IsoDate, days: number): IsoDate => fromDayNumber(toDayNumber(iso) + days);

export const diffDays = (from: IsoDate, to: IsoDate): number => toDayNumber(to) - toDayNumber(from);

/** 0 = Sunday … 6 = Saturday, the same numbering Carbon uses on the server. */
export const weekday = (iso: IsoDate): number => new Date(toDayNumber(iso) * DAY_MS).getUTCDay();

/** Column in a Persian week, where Saturday comes first. */
export const persianColumn = (iso: IsoDate): number => (weekday(iso) + 1) % 7;

/** Every charged night of a stay. The check-out day is not a night. */
export const nightsOf = (checkIn: IsoDate, checkOut: IsoDate): IsoDate[] =>
  Array.from({ length: Math.max(0, diffDays(checkIn, checkOut)) }, (_, i) => addDays(checkIn, i));

/** Today where the villa is, wherever the visitor's device or the server happens to be. */
export const todayIn = (timeZone: string, now: Date = new Date()): IsoDate =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

export const todayInTehran = (now?: Date): IsoDate => todayIn("Asia/Tehran", now);

// --- Jalali conversion -------------------------------------------------------
// Years in which the 33-year leap cycle is broken (Borkowski's algorithm).
const BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
const div = (a: number, b: number): number => Math.trunc(a / b);
const mod = (a: number, b: number): number => a - div(a, b) * b;

/** Day in March on which the Jalali year starts, and whether that year is leap. */
function jalaliYearInfo(jy: number): { march: number; leap: boolean } {
  let leapJ = -14;
  let previous = BREAKS[0];
  let jump = 0;

  for (let i = 1; i < BREAKS.length; i++) {
    jump = BREAKS[i] - previous;
    if (jy < BREAKS[i]) break;
    leapJ += div(jump, 33) * 8 + div(mod(jump, 33), 4);
    previous = BREAKS[i];
  }

  let n = jy - previous;
  leapJ += div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;

  const gy = jy + 621;
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  const position = mod(mod(n + 1, 33) - 1, 4);

  return { march, leap: position === 0 };
}

const jalaliYearStart = (jy: number): number =>
  Date.UTC(jy + 621, 2, jalaliYearInfo(jy).march) / DAY_MS;

export function toJalali(iso: IsoDate): JalaliDate {
  const day = toDayNumber(iso);
  let year = Number(iso.slice(0, 4)) - 621;
  if (day < jalaliYearStart(year)) year -= 1;

  const offset = day - jalaliYearStart(year);
  return offset < 186
    ? { year, month: 1 + div(offset, 31), day: 1 + mod(offset, 31) }
    : { year, month: 7 + div(offset - 186, 30), day: 1 + mod(offset - 186, 30) };
}

export function fromJalali({ year, month, day }: JalaliDate): IsoDate {
  const offset = month <= 6 ? (month - 1) * 31 : 186 + (month - 7) * 30;
  return fromDayNumber(jalaliYearStart(year) + offset + day - 1);
}

export function jalaliMonthLength(year: number, month: number): number {
  if (month <= 6) return 31;
  if (month <= 11) return 30;
  return jalaliYearInfo(year).leap ? 30 : 29;
}

export type JalaliMonth = { year: number; month: number };

export function shiftMonth({ year, month }: JalaliMonth, by: number): JalaliMonth {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export const monthDays = ({ year, month }: JalaliMonth): IsoDate[] =>
  Array.from({ length: jalaliMonthLength(year, month) }, (_, i) => fromJalali({ year, month, day: i + 1 }));
