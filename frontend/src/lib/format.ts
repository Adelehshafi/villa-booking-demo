import { toJalali, weekday, type IsoDate } from "./dates";

export const MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
export const WEEKDAYS_SHORT = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
const WEEKDAYS = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];

const number = new Intl.NumberFormat("fa-IR");
const plain = new Intl.NumberFormat("fa-IR", { useGrouping: false });

export const fa = (value: number): string => number.format(value);
export const faPlain = (value: number): string => plain.format(value);
export const toman = (value: number): string => `${fa(value)} تومان`;

/** Digits inside codes and phone numbers, e.g. "0912" -> "۰۹۱۲". */
export const faDigits = (text: string): string => text.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

export const latinDigits = (text: string): string =>
  text.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));

/** Short price for a calendar cell, in thousands or millions of Toman. */
export const compactPrice = (value: number): string =>
  value >= 1_000_000 ? `${fa(Math.round(value / 100_000) / 10)}` : `${fa(Math.round(value / 1000))}ه`;

export const jalaliDay = (iso: IsoDate): string => faPlain(toJalali(iso).day);

export function jalaliText(iso: IsoDate, withWeekday = false): string {
  const { month, day } = toJalali(iso);
  return `${withWeekday ? `${WEEKDAYS[weekday(iso)]} ` : ""}${faPlain(day)} ${MONTHS[month - 1]}`;
}

export function jalaliNumeric(iso: IsoDate): string {
  const { year, month, day } = toJalali(iso);
  return faDigits(`${year}/${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")}`);
}
