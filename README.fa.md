<div dir="rtl">

[English](README.md)

# نمونهٔ رزرو ویلا با Laravel و Next.js

یک نمونهٔ کوچک ولی کامل از رزرو ویلا. تمرکزش روی خطاهایی است که در سایت‌های رزرو زیاد پیش می‌آید: رزرو هم‌زمان یک تاریخ، قیمت اشتباه، جابه‌جا شدن تاریخ، تمام شدن نشست و سئو.

**[دیدن نسخهٔ زنده](https://adelehshafi.github.io/villa-booking-demo/?lang=fa)**

> ویلا، مهمان‌ها و قیمت‌ها ساختگی‌اند. نسخهٔ زنده روی هاست ثابت است و PHP ندارد؛ برای همین سرور در آن شبیه‌سازی شده است. کد واقعی Laravel در پوشهٔ `backend` است و صفحهٔ Next.js می‌تواند مستقیم به آن وصل شود.

## از کجا شروع کنید

1. در نسخهٔ زنده، از نوار پایین «بازرس سیستم و امنیت» و بعد «شبیه‌ساز خطا» را باز کنید.
2. «تداخل رزرو هم‌زمان» را بزنید و واکنش تقویم و درخواست‌ها را ببینید.
3. تب «مقایسهٔ کد» علت هر خطا و اصلاحش را نشان می‌دهد.
4. «حالت میزبان» را روشن کنید، یک شب را ببندید و نتیجه را در تقویم مهمان ببینید.
5. با Ctrl+K فهرست فرمان‌ها باز می‌شود. تور یک‌دقیقه‌ای هم از همان‌جا شروع می‌شود.

## خطاها، راه‌حل و تست هر کدام

| خطا | راه‌حل | تست |
|---|---|---|
| دو نفر یک تاریخ را می‌گیرند | قفل روی ردیف ویلا، به‌همراه `unique(property_id, night)` در پایگاه داده | [ConcurrentBookingTest](backend/tests/Feature/ConcurrentBookingTest.php)، با ۸ پردازش واقعی PHP |
| پول روز خروج هم حساب می‌شود، آخر هفته اشتباه است | بازهٔ نیمه‌باز برای شب‌ها و آخر هفتهٔ ایران در تنظیمات | [PricingTest](backend/tests/Feature/PricingTest.php) و [فایل مشترک قیمت](contracts/pricing-cases.json) |
| با قطع اینترنت دو رزرو ثبت می‌شود | `Idempotency-Key` که در تلاش دوباره عوض نمی‌شود | [BookingApiTest](backend/tests/Feature/BookingApiTest.php) |
| مبلغی کسر می‌شود که مهمان ندیده | مقایسهٔ `expected_total` با قیمت سرور و پاسخ 409 | [BookingApiTest](backend/tests/Feature/BookingApiTest.php) |
| تاریخ یک روز عقب می‌رود | تاریخ به شکل روز تقویم، بدون ساعت و منطقهٔ زمانی | [lib.test.ts](frontend/tests/lib.test.ts) |
| با خطای 419 فرم از دست می‌رود | یک بار تازه کردن توکن و تکرار همان درخواست | [lib.test.ts](frontend/tests/lib.test.ts) |
| مرور تقویم، سهمیهٔ ورود را تمام می‌کند | محدودیت جداگانه برای هر نوع درخواست | [HostCalendarTest](backend/tests/Feature/HostCalendarTest.php) |
| گوگل صفحهٔ خالی می‌بیند | HTML کامل از سرور، عنوان، canonical و دادهٔ ساختاریافته | [seo-check.mjs](frontend/tests/seo-check.mjs) |

کد قدیمیِ این جدول برای همین نمونه نوشته شده و فقط در [tests/Legacy](backend/tests/Legacy/LegacyBooking.php) است، تا تست نشان دهد خطا واقعاً رخ می‌دهد.

## تصمیم‌های فنی

- **قیمت نهایی فقط در سرور حساب می‌شود.** مرورگر فوراً یک برآورد نشان می‌دهد، ولی دکمهٔ رزرو بعد از تأیید سرور فعال می‌شود.
- **کد 409 برای تداخل و 422 برای ورودی نامعتبر.** کلاینت از روی فیلد `code` تصمیم می‌گیرد، نه از روی متن پیام.
- **نگه داشتن تاریخ ۱۵ دقیقه است.** تاریخ پرداخت‌نشده حتی قبل از اجرای پاک‌سازی زمان‌بندی‌شده هم آزاد حساب می‌شود.
- **انگلیسی پیش‌فرض است و فارسی با یک دکمه یا `?lang=fa` باز می‌شود.** انگلیسی یک ویلای نمونه در کالیفرنیا با تقویم میلادی و دلار نشان می‌دهد و فارسی ویلای چابکسر با تقویم شمسی و تومان. با عوض کردن زبان، تاریخ و فرم شما می‌ماند. API همیشه تاریخ ISO و تومان ذخیره می‌کند.
- **کلاینت در هر دو حالت یکی است.** سرور شبیه‌سازی‌شده همان مسیرها، کدها و JSON را برمی‌گرداند و فقط لایهٔ ارسال عوض می‌شود.

## اجرا

بدون PHP، با سرور شبیه‌سازی‌شده:

</div>

```bash
cd frontend
npm install
npm run dev
```

<div dir="rtl">

با Laravel واقعی (PHP 8.2 به بالا و Composer):

</div>

```bash
cd backend
composer run setup        # installs, migrates and prints the sample host login
php artisan serve

# in another terminal
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

<div dir="rtl">

تست‌ها:

</div>

```bash
cd backend && composer run check            # Pint, PHPStan, PHPUnit
cd frontend && npm test && npm run lint && npm run typecheck
npm run build:standalone && npm run check:seo   # rebuilds ../index.html
```

<div dir="rtl">

## قبل از استفاده در پروژهٔ واقعی

- پرداخت آزمایشی است. درگاه واقعی باید سمت سرور تأیید شود؛ مسیر `demo-pay` در محیط production ثبت نمی‌شود.
- تست‌ها روی SQLite اجرا شده‌اند. قفل طوری نوشته شده که روی MySQL و PostgreSQL هم کار کند، ولی باید آنجا هم تست شود.
- دموی زنده در گوگل دیده می‌شود و در عنوانش نوشته شده که نمونه است، چون ویلا واقعی نیست.

عکس‌ها از [Pixabay](https://pixabay.com) هستند و نام عکاس‌ها در [credits.json](frontend/public/photos/credits.json) آمده است. فونت‌های Plus Jakarta Sans، JetBrains Mono و وزیرمتن با مجوز OFL استفاده شده‌اند.

</div>
