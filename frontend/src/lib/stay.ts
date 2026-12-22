import { addDays, diffDays, nightsOf, type IsoDate } from "./dates";
import { isPeak } from "./pricing";
import type { CalendarNight } from "./types";

export const PEAK_MIN_NIGHTS = 2;
export const MAX_NIGHTS = 30;

export type Calendar = ReadonlyMap<IsoDate, CalendarNight>;
export type Range = { checkIn: IsoDate | null; checkOut: IsoDate | null };

export const EMPTY_RANGE: Range = { checkIn: null, checkOut: null };

export const isFree = (calendar: Calendar, night: IsoDate): boolean => calendar.get(night)?.status === "available";

export const minimumNights = (calendar: Calendar, nights: IsoDate[]): number =>
  nights.some((night) => isPeak(calendar.get(night)?.kind ?? "base")) ? PEAK_MIN_NIGHTS : 1;

export type RangeProblem = "order" | "occupied" | "minimum" | "maximum";

export function checkRange(calendar: Calendar, checkIn: IsoDate, checkOut: IsoDate): RangeProblem | null {
  const nights = nightsOf(checkIn, checkOut);
  if (nights.length === 0) return "order";
  if (nights.length > MAX_NIGHTS) return "maximum";
  if (!nights.every((night) => isFree(calendar, night))) return "occupied";
  if (nights.length < minimumNights(calendar, nights)) return "minimum";
  return null;
}

/** First night on or after `checkIn` that is taken: the latest possible check-out day. */
export function lastCheckOut(calendar: Calendar, checkIn: IsoDate): IsoDate {
  let day = checkIn;
  while (isFree(calendar, day) && diffDays(checkIn, day) < MAX_NIGHTS) day = addDays(day, 1);
  return day;
}

/** Closest free stay of the same length, looking both ways from the wanted date. */
export function nearestAlternative(calendar: Calendar, wanted: IsoDate, length: number): { checkIn: IsoDate; checkOut: IsoDate } | null {
  for (let distance = 0; distance <= 60; distance++) {
    for (const offset of distance === 0 ? [0] : [distance, -distance]) {
      const checkIn = addDays(wanted, offset);
      const checkOut = addDays(checkIn, length);
      if (checkRange(calendar, checkIn, checkOut) === null) return { checkIn, checkOut };
    }
  }
  return null;
}

export type Selection = { range: Range; problem: RangeProblem | null };

/** Two-click selection as a pure function, so every path can be tested without a browser. */
export function selectDay(calendar: Calendar, current: Range, day: IsoDate): Selection {
  const start = (): Selection =>
    isFree(calendar, day)
      ? { range: { checkIn: day, checkOut: null }, problem: null }
      : { range: current, problem: "occupied" };

  if (!current.checkIn || current.checkOut) return start();
  if (day === current.checkIn) return { range: EMPTY_RANGE, problem: null };
  if (day < current.checkIn) return start();

  const problem = checkRange(calendar, current.checkIn, day);
  return problem ? { range: current, problem } : { range: { checkIn: current.checkIn, checkOut: day }, problem: null };
}
