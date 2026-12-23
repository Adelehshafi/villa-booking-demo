import { monthDays, persianColumn, toJalali, weekday, type IsoDate, type JalaliDate, type JalaliMonth } from "./dates";
import { getLang } from "./lang";

/**
 * The calendar the visitor reads: Gregorian months in English, Jalali months in Persian.
 * Bookings always use plain ISO dates, so both views show the same nights.
 */
export type CalendarMonth = JalaliMonth;

export const calendarDate = (iso: IsoDate): JalaliDate => {
  if (getLang() === "fa") return toJalali(iso);
  const [year, month, day] = iso.split("-").map(Number);
  return { year, month, day };
};

/** Column of a day in the week: Sunday comes first in English, Saturday in Persian. */
export const weekColumn = (iso: IsoDate): number => (getLang() === "fa" ? persianColumn(iso) : weekday(iso));

export function daysOfMonth({ year, month }: CalendarMonth): IsoDate[] {
  if (getLang() === "fa") return monthDays({ year, month });
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const two = (value: number) => String(value).padStart(2, "0");
  return Array.from({ length }, (_, i) => `${year}-${two(month)}-${two(i + 1)}`);
}
