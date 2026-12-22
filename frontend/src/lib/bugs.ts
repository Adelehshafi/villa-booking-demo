import { addDays, nightsOf, weekday, type IsoDate } from "./dates";
import { REPO_URL } from "./content";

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

export const BUGS: readonly BugCase[] = [
  {
    id: "race",
    title: "رزرو هم‌زمان یک تاریخ",
    symptom: "دو مهمان در یک لحظه دکمه را می‌زنند و هر دو رزرو می‌گیرند.",
    cause: "بین «بررسی خالی بودن» و «ثبت» فاصله هست و هر دو درخواست از بررسی رد می‌شوند.",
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
    // unique(property_id, night) is the last line of defence
    OccupiedNight::insert($rows);
}, attempts: 3);`,
    proof: "تست با ۸ پردازش واقعی PHP: کد قدیمی چند رزرو ثبت می‌کند، کد جدید دقیقاً یکی.",
    link: file("backend/tests/Feature/ConcurrentBookingTest.php"),
  },
  {
    id: "price",
    title: "قیمت اشتباه اقامت",
    symptom: "مهمان برای دو شب، پول سه روز را می‌دهد یا نرخ آخر هفته روی روز اشتباه می‌نشیند.",
    cause: "روز خروج هم شب حساب شده و isWeekend در Carbon یعنی شنبه و یکشنبه.",
    before: `for ($d = $checkIn; $d <= $checkOut; $d->addDay()) {
    $total += $d->isWeekend() ? $weekend : $base;
}`,
    after: `// half-open range: the check-out day is not a night
foreach ($stay->nights() as $night) {
    $total += in_array(Carbon::parse($night)->dayOfWeek, [3, 4], true)
        ? $weekend   // Wednesday and Thursday nights
        : $base;
}`,
    proof: "PHP و TypeScript هر دو با یک فایل نمونهٔ مشترک تست می‌شوند تا قیمت دو طرف همیشه یکی بماند.",
    link: file("contracts/pricing-cases.json"),
  },
  {
    id: "date",
    title: "یک روز جابه‌جا شدن تاریخ",
    symptom: "مهمان چهارشنبه را انتخاب می‌کند ولی سه‌شنبه ثبت می‌شود.",
    cause: "نیمه‌شب تهران هنوز روز قبل در UTC است و toISOString تاریخ را یک روز عقب می‌برد.",
    before: `const day = new Date(2027, 0, 6); // Wednesday, Tehran
day.toISOString().slice(0, 10);  // "2027-01-05"`,
    after: `// a booking date is a calendar day, not a moment
type IsoDate = string; // "2027-01-06"
addDays("2027-01-06", 1); // "2027-01-07", in any time zone`,
    proof: "تبدیل شمسی برای همهٔ روزهای ۴۰ سال با تقویم خود مرورگر مقایسه می‌شود.",
    link: file("frontend/src/lib/dates.ts"),
  },
  {
    id: "seo",
    title: "صفحهٔ خالی برای گوگل",
    symptom: "عنوان همهٔ صفحه‌ها یکی است و متن ویلا در HTML اولیه نیست.",
    cause: "کل صفحه بعد از بارگذاری در مرورگر ساخته می‌شود.",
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
    proof: "تستی روی HTML خام، عنوان، canonical، دادهٔ ساختاریافته و متن ویلا را بررسی می‌کند.",
    link: file("frontend/src/app/page.tsx"),
  },
];
