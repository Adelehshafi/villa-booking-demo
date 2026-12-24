import { addDays, nightsOf, weekday, type IsoDate } from "./dates";
import { REPO_URL } from "./content";
import { T } from "./lang";

/** The wrong price loop, reproduced so the page can show the difference for real dates. */
export function legacyNightsTotal(checkIn: IsoDate, checkOut: IsoDate, basePrice: number, weekendPrice: number): number {
  return nightsOf(checkIn, addDays(checkOut, 1)).reduce((sum, day) => sum + (weekday(day) === 0 || weekday(day) === 6 ? weekendPrice : basePrice), 0);
}

export type BugCase = {
  id: string;
  title: string;
  symptom: string;
  cause: string;
  before: string;
  after: string;
  proof: string;
  link: string;
};

const file = (path: string) => `${REPO_URL}/blob/main/${path}`;

export const bugs = (): BugCase[] => [
  {
    id: "race",
    title: T("Two bookings for the same dates", "رزرو هم‌زمان یک تاریخ"),
    symptom: T("Two guests press the button at the same moment, and both get a booking.", "دو مهمان در یک لحظه دکمه را می‌زنند و هر دو رزرو می‌گیرند."),
    cause: T("There is a gap between checking availability and saving, so both requests pass the check.", "بین «بررسی خالی بودن» و «ثبت» فاصله هست و هر دو درخواست از بررسی رد می‌شوند."),
    before: `if (Booking::overlaps($in, $out)->exists()) {
    return $this->unavailable();
}
// another request passes the same check here
Booking::create($data);`,
    after: `DB::transaction(function () {
    $villa = $this->lock($property->id);
    if ($taken = $this->takenNights($villa, $stay)) {
        throw ApiException::datesUnavailable($taken);
    }
    // unique(property_id, night) is the last line of defense
    OccupiedNight::insert($rows);
}, attempts: 3);`,
    proof: T("Tested with 8 real PHP processes: the old code saves several bookings, and the new code saves exactly one.", "تست با ۸ پردازش واقعی PHP: کد قدیمی چند رزرو ثبت می‌کند، کد جدید دقیقاً یکی."),
    link: file("backend/tests/Feature/ConcurrentBookingTest.php"),
  },
  {
    id: "price",
    title: T("Wrong price for a stay", "قیمت اشتباه اقامت"),
    symptom: T("A guest pays for three days on a two-night stay, or the weekend rate lands on the wrong day.", "مهمان برای دو شب، پول سه روز را می‌دهد یا نرخ آخر هفته روی روز اشتباه می‌نشیند."),
    cause: T("The check-out day is counted as a night, and Carbon’s isWeekend means Saturday and Sunday, while weekend nights are Friday and Saturday.", "روز خروج هم شب حساب شده و isWeekend در Carbon یعنی شنبه و یکشنبه."),
    before: `for ($d = $checkIn; $d <= $checkOut; $d->addDay()) {
    $total += $d->isWeekend() ? $weekend : $base;
}`,
    after: `// half-open range: the check-out day is not a night
foreach ($stay->nights() as $night) {
    $total += in_array(Carbon::parse($night)->dayOfWeek, ${T("[5, 6]", "[3, 4]")}, true)
        ? $weekend   // ${T("Friday and Saturday nights", "Wednesday and Thursday nights")}
        : $base;
}`,
    proof: T("PHP and TypeScript are tested against one shared file of examples, so both sides always agree on the price. The Laravel project itself is set to the weekend in Iran, Wednesday and Thursday nights.", "PHP و TypeScript هر دو با یک فایل نمونهٔ مشترک تست می‌شوند تا قیمت دو طرف همیشه یکی بماند."),
    link: file("contracts/pricing-cases.json"),
  },
  {
    id: "date",
    title: T("Dates off by one day", "یک روز جابه‌جا شدن تاریخ"),
    symptom: T("A guest chooses Wednesday, but Tuesday is saved.", "مهمان چهارشنبه را انتخاب می‌کند ولی سه‌شنبه ثبت می‌شود."),
    cause: T("Midnight in Berlin is still the previous day in UTC, so toISOString moves the date back by one day.", "نیمه‌شب تهران هنوز روز قبل در UTC است و toISOString تاریخ را یک روز عقب می‌برد."),
    before: `const day = new Date(2027, 0, 6); // Wednesday, ${T("Berlin", "Tehran")}
day.toISOString().slice(0, 10);  // "2027-01-05"`,
    after: `// a booking date is a calendar day, not a moment
type IsoDate = string; // "2027-01-06"
addDays("2027-01-06", 1); // "2027-01-07", in any time zone`,
    proof: T("Persian calendar conversion is compared with the platform’s own calendar for every day across 40 years.", "تبدیل شمسی برای همهٔ روزهای ۴۰ سال با تقویم خود مرورگر مقایسه می‌شود."),
    link: file("frontend/src/lib/dates.ts"),
  },
  {
    id: "seo",
    title: T("An empty page for Google", "صفحهٔ خالی برای گوگل"),
    symptom: T("Every page has the same title, and the villa’s text is missing from the initial HTML.", "عنوان همهٔ صفحه‌ها یکی است و متن ویلا در HTML اولیه نیست."),
    cause: T("The whole page is built in the browser after it loads.", "کل صفحه بعد از بارگذاری در مرورگر ساخته می‌شود."),
    before: `"use client";
useEffect(() => {
  fetch(url).then(r => r.json()).then(setVilla);
}, []);
if (!villa) return <Spinner />; // all a crawler receives`,
    after: `// Server Component: full HTML, own title, structured data
export async function generateMetadata() {
  const villa = await getVilla(code);
  return { title: villa.title, alternates: { canonical } };
}`,
    proof: T("A test checks the raw HTML for the title, canonical link, structured data, and villa text.", "تستی روی HTML خام، عنوان، canonical، دادهٔ ساختاریافته و متن ویلا را بررسی می‌کند."),
    link: file("frontend/src/app/page.tsx"),
  },
];
