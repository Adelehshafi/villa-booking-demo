import { T } from "./lang";

/** Sample content. The villa, the host and the rating are made up for this demo. */
export const REPO_URL = "https://github.com/Adelehshafi/villa-booking-demo";

export const VILLA_CODE = "VB-804";

export const villa = () => ({
  title: T("Modern Pool Villa in Chaboksar", "ویلا مدرن استخردار چابکسر"),
  location: T("Seaside area, Chaboksar, Gilan, Iran", "گیلان، چابکسر، منطقه ساحلی"),
  rating: T("4.94", "۴٫۹۴"),
  reviews: T("78", "۷۸"),
  summary: T(
    "A three-bedroom villa with a heated pool, a game room, and a private yard, set between the forest and the sea. Ideal for families and groups of up to 10.",
    "ویلای سه‌خوابه با استخر آبگرم، اتاق بازی و حیاط اختصاصی؛ بین جنگل و دریا، مناسب خانواده و گروه‌های تا ۱۰ نفر.",
  ),
  description: T(
    "The living room opens onto the pool, and its tall windows fill it with light from morning to evening. All three bedrooms have their own bathrooms, and the kitchen is fully equipped for group cooking. In the evening, relax by the barbecue or play billiards in the game room. The beach and the forest are both close by.",
    "نشیمن رو به استخر باز می‌شود و پنجره‌های بلندش از صبح تا عصر نور دارند. هر سه اتاق خواب سرویس جداگانه دارند و آشپزخانه برای پخت‌وپز گروهی کامل است. شب‌ها می‌توانید کنار باربیکیو بنشینید یا در اتاق بازی بیلیارد بزنید. ساحل و جنگل هر دو نزدیک‌اند.",
  ),
});

export const amenities = () =>
  [
    {
      icon: "pool",
      title: T("Pool and outdoors", "استخر و فضای باز"),
      items: [
        T("Heated outdoor pool, open all year, with automatic filtration", "استخر آبگرم روباز چهارفصل با تصفیهٔ اتوماتیک"),
        T("Gas and charcoal barbecues", "باربیکیو گازی و ذغالی"),
        T("Private yard with sun loungers", "حیاط اختصاصی و صندلی آفتاب‌گیر"),
        T("Private parking for four cars", "پارکینگ اختصاصی برای ۴ خودرو"),
      ],
    },
    {
      icon: "game",
      title: T("Entertainment", "سرگرمی"),
      items: [T("Pool table", "میز بیلیارد"), T("Foosball table", "فوتبال‌دستی"), T("Sound system", "سیستم صوتی"), T("Smart TV", "تلویزیون هوشمند")],
    },
    {
      icon: "kitchen",
      title: T("Kitchen", "آشپزخانه"),
      items: [T("Refrigerator and freezer", "یخچال و فریزر"), T("Stove and oven", "اجاق گاز و فر"), T("Tea and coffee makers", "چای‌ساز و قهوه‌ساز"), T("Tableware for 10", "ظرف کامل برای ۱۰ نفر")],
    },
    {
      icon: "comfort",
      title: T("Comfort and safety", "رفاه و ایمنی"),
      items: [
        T("High-speed fiber internet", "اینترنت فیبرنوری پرسرعت"),
        T("Heating and cooling in every room", "سرمایش و گرمایش در همهٔ اتاق‌ها"),
        T("Fire extinguisher and first aid kit", "کپسول آتش‌نشانی و جعبهٔ کمک‌های اولیه"),
        T("Fresh linens and towels", "ملحفه و حولهٔ تمیز"),
      ],
    },
  ] as const;

export const rules = () =>
  [
    { icon: "in", title: T("Check-in", "ورود"), text: T("From 2:00 PM", "از ساعت ۱۴:۰۰") },
    { icon: "out", title: T("Check-out", "خروج"), text: T("By 12:00 PM (noon)", "تا ساعت ۱۲:۰۰") },
    { icon: "party", title: T("Parties", "مهمانی"), text: T("Quiet get-togethers are welcome. No loud music after 11:00 PM.", "دورهمی آرام آزاد است؛ موسیقی بلند بعد از ساعت ۲۳ ممنوع") },
    { icon: "pet", title: T("Pets", "حیوان خانگی"), text: T("Allowed in the yard only, by prior arrangement", "فقط در حیاط و با هماهنگی قبلی") },
    { icon: "smoke", title: T("Smoking", "سیگار"), text: T("Outdoors only", "فقط در فضای باز") },
    { icon: "id", title: T("ID", "مدارک"), text: T("All guests must show ID at check-in", "کارت ملی همهٔ مهمانان هنگام تحویل") },
  ] as const;

export const cancellation = () =>
  [
    { id: "easy", title: T("Flexible", "آسان"), text: T("Full refund of the prepayment up to 24 hours before check-in.", "تا ۲۴ ساعت قبل از ورود، کل پیش‌پرداخت برمی‌گردد.") },
    {
      id: "medium",
      title: T("Moderate", "متوسط"),
      text: T("Full refund of the prepayment up to 5 days before check-in. After that, one night is charged.", "تا ۵ روز قبل از ورود، کل پیش‌پرداخت برمی‌گردد. بعد از آن، مبلغ یک شب کسر می‌شود."),
      current: true,
    },
    {
      id: "strict",
      title: T("Strict", "سخت‌گیرانه"),
      text: T("50% refund of the prepayment up to 14 days before check-in. After that, no refund.", "تا ۱۴ روز قبل از ورود، نصف پیش‌پرداخت برمی‌گردد. بعد از آن مبلغی برنمی‌گردد."),
    },
  ] as const;
