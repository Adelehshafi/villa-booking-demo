import { addDays, weekday, type IsoDate } from "./dates";
import { getLang, T } from "./lang";
import { SAMPLE_PROPERTY } from "./sample-property";

/**
 * What differs between countries. The Laravel code in backend/ is set up for a villa in Iran.
 * On the English page, the simulated server runs the same rules for a villa in California.
 */
export type Market = {
  timeZone: string;
  weekendNights: readonly number[];
  place: { title: string; city: string };
  voucher: string;
  holiday: (night: IsoDate) => { price: number; label: () => string } | null;
};

const revolution = () => T("Islamic Revolution Day", "پیروزی انقلاب");
const nowruz = () => T("Nowruz (Persian New Year)", "نوروز");

/** The same sample data as backend/database/seeders/DatabaseSeeder.php. */
export const IRAN: Market = {
  timeZone: "Asia/Tehran",
  weekendNights: [3, 4],
  place: { title: SAMPLE_PROPERTY.title, city: SAMPLE_PROPERTY.city },
  voucher: "VILLA1405",
  holiday: (night) =>
    night === "2027-02-11" ? { price: 8_900_000, label: revolution } : night >= "2027-03-20" && night <= "2027-03-31" ? { price: 9_800_000, label: nowruz } : null,
};

const HOLIDAY_PRICE = 9_800_000;
const US_HOLIDAYS: Record<string, (() => string) | undefined> = {
  "12-24": () => T("Christmas", "کریسمس"),
  "12-25": () => T("Christmas", "کریسمس"),
  "12-31": () => T("New Year", "سال نو میلادی"),
  "01-01": () => T("New Year", "سال نو میلادی"),
  "07-03": () => T("Independence Day", "روز استقلال آمریکا"),
  "07-04": () => T("Independence Day", "روز استقلال آمریکا"),
};

/** The night before a Monday holiday: the third Monday of February, and the last one of May. */
function longWeekend(night: IsoDate): (() => string) | null {
  const monday = addDays(night, 1);
  if (weekday(monday) !== 1) return null;
  const [month, day] = monday.slice(5).split("-").map(Number);
  if (month === 2 && day >= 15 && day <= 21) return () => T("Presidents’ Day weekend", "تعطیلات روز رؤسای جمهور");
  if (month === 5 && day >= 25) return () => T("Memorial Day weekend", "تعطیلات روز یادبود");
  return null;
}

export const CALIFORNIA: Market = {
  timeZone: "America/Los_Angeles",
  weekendNights: [5, 6],
  place: { title: "Modern Pool Villa in Carmel", city: "Carmel" },
  voucher: "STAY10",
  holiday: (night) => {
    const label = US_HOLIDAYS[night.slice(5)] ?? longWeekend(night);
    return label ? { price: HOLIDAY_PRICE, label } : null;
  },
};

/** The market of the page. A real server decides for itself, and that server is in Iran. */
export const marketOf = (simulated: boolean): Market => (simulated && getLang() === "en" ? CALIFORNIA : IRAN);

export const weekendText = (simulated: boolean): string =>
  marketOf(simulated) === CALIFORNIA ? "Friday and Saturday nights" : T("Wednesday and Thursday nights", "شب‌های چهارشنبه و پنجشنبه");
