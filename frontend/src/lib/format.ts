import { weekday, type IsoDate } from "./dates";
import { getLang, T } from "./lang";
import { calendarDate, type CalendarMonth } from "./local-calendar";

const MONTHS = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  fa: ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"],
};
const WEEKDAYS = {
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  fa: ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"],
};
const WEEK_HEADER = { en: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"], fa: ["ش", "ی", "د", "س", "چ", "پ", "ج"] };

export const weekHeader = (): string[] => WEEK_HEADER[getLang()];

const numbers = { en: new Intl.NumberFormat("en-US"), fa: new Intl.NumberFormat("fa-IR") };
const plain = new Intl.NumberFormat("fa-IR", { useGrouping: false });
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const wholeDollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export const num = (value: number): string => numbers[getLang()].format(value);
const numPlain = (value: number): string => (getLang() === "fa" ? plain.format(value) : String(value));

/** "1 guest", "2 guests". Persian nouns keep one form after a number. */
export const counted = (value: number, one: string, fa: string): string => T(`${num(value)} ${one}${value === 1 ? "" : "s"}`, `${num(value)} ${fa}`);

// --- Money --------------------------------------------------------------------
// The API stores whole Iranian toman. The English page shows US dollars at a fixed sample rate.
const TOMAN_PER_DOLLAR = 25_000;

export const toLocalAmount = (toman: number): number => (getLang() === "fa" ? toman : toman / TOMAN_PER_DOLLAR);
export const fromLocalAmount = (amount: number): number => (getLang() === "fa" ? amount : amount * TOMAN_PER_DOLLAR);

export function money(toman: number): string {
  if (getLang() === "fa") return `${num(toman)} تومان`;
  const amount = toLocalAmount(toman);
  return (Number.isInteger(amount) ? wholeDollars : dollars).format(amount);
}

/** Short price for a calendar cell: whole dollars, or millions of toman. */
export function compactPrice(toman: number): string {
  if (getLang() === "en") return wholeDollars.format(toLocalAmount(toman));
  return toman >= 1_000_000 ? num(Math.round(toman / 100_000) / 10) : `${num(Math.round(toman / 1000))}ه`;
}

// --- Digits and phone numbers ---------------------------------------------------

/** Digits inside codes and clocks, e.g. "14:05" -> "۱۴:۰۵" on the Persian page. */
export const localDigits = (text: string): string => (getLang() === "fa" ? text.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]) : text);

export const latinDigits = (text: string): string =>
  text.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));

export const normalizePhone = (text: string): string => latinDigits(text).replace(/[\s()-]/g, "");

/** An Iranian mobile number, or any number with its country code. */
export const isPhone = (text: string): boolean => /^(09\d{9}|\+[1-9]\d{7,14})$/.test(normalizePhone(text));

export const phoneError = (): string => T("Enter a mobile number with its country code, such as +1 202 555 0123.", "شمارهٔ موبایل باید مثل ۰۹۱۲۳۴۵۶۷۸۹ باشد.");

// --- Dates ----------------------------------------------------------------------

export const dayNumber = (iso: IsoDate): string => numPlain(calendarDate(iso).day);

export const monthTitle = ({ year, month }: CalendarMonth): string => `${MONTHS[getLang()][month - 1]} ${numPlain(year)}`;

/** "January 6" or "Wed, Jan 6"; in Persian "۱۶ دی" or "چهارشنبه ۱۶ دی". */
export function dateText(iso: IsoDate, withWeekday = false): string {
  const { month, day } = calendarDate(iso);
  const name = MONTHS[getLang()][month - 1];
  const dayName = WEEKDAYS[getLang()][weekday(iso)];
  return T(withWeekday ? `${dayName}, ${name.slice(0, 3)} ${day}` : `${name} ${day}`, `${withWeekday ? `${dayName} ` : ""}${numPlain(day)} ${name}`);
}

export const rangeText = (from: IsoDate, to: IsoDate, withWeekday = false): string =>
  T(`${dateText(from, withWeekday)} – ${dateText(to, withWeekday)}`, `${dateText(from, withWeekday)} تا ${dateText(to, withWeekday)}`);

/** With the year, for the receipt. */
export function fullDate(iso: IsoDate): string {
  const { year, month, day } = calendarDate(iso);
  const numeric = `${year}/${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")}`;
  return T(`${dateText(iso, true)}, ${year}`, `${dateText(iso, true)}، ${localDigits(numeric)}`);
}
