# Villa Booking Demo with Laravel and Next.js

**English** | [فارسی](README.fa.md)

A small but complete villa booking app. It focuses on the failures booking sites run into most: two bookings for the same dates, wrong prices, dates that shift by a day, expired sessions, and poor SEO.

**[View the live demo](https://adelehshafi.github.io/villa-booking-demo/)**

![The villa page](docs/villa.jpg)

> The villa, host, rating, and prices are made up. The live demo runs on static hosting without PHP, so its server is simulated in the browser. The real Laravel code is in the `backend` folder, and the Next.js page can connect to it directly.

## Where to start

1. In the live demo, open **Laravel API simulator and error log**.
2. Press **Simultaneous booking conflict** and watch how the calendar and the requests respond.
3. Open the **Code before and after** tab to see the cause of each failure and its fix.
4. Turn on **Host mode**, close a night, and check the result in the guest calendar.

![The console, with code before and after](docs/console.jpg)

## Failures, fixes, and tests

| Failure | Fix | Test |
|---|---|---|
| Two people book the same dates | A lock on the villa row, plus `unique(property_id, night)` in the database | [ConcurrentBookingTest](backend/tests/Feature/ConcurrentBookingTest.php), with 8 real PHP processes |
| The check-out day is charged, or the weekend rate lands on the wrong day | A half-open range of nights, and the Iranian weekend in the settings | [PricingTest](backend/tests/Feature/PricingTest.php) and the [shared pricing cases](contracts/pricing-cases.json) |
| A lost connection creates two bookings | An `Idempotency-Key` that stays the same on every retry | [BookingApiTest](backend/tests/Feature/BookingApiTest.php) |
| A guest is charged a total they never saw | `expected_total` is compared with the server's price, and a mismatch returns 409 | [BookingApiTest](backend/tests/Feature/BookingApiTest.php) |
| Dates move back by one day | Dates are plain calendar days, with no time or time zone | [lib.test.ts](frontend/tests/lib.test.ts) |
| A 419 error clears the form | The token is refreshed once and the same request is repeated | [lib.test.ts](frontend/tests/lib.test.ts) |
| Browsing the calendar uses up the sign-in limit | A separate rate limit for each kind of request | [HostCalendarTest](backend/tests/Feature/HostCalendarTest.php) |
| Google sees an empty page | Complete HTML from the server, with a title, canonical link, and structured data | [seo-check.mjs](frontend/tests/seo-check.mjs) |

The faulty code in this table was written for this demo and lives only in [tests/Legacy](backend/tests/Legacy/LegacyBooking.php), so the tests can prove that each failure really happens.

## Technical decisions

- **Only the server decides the final price.** The browser shows an estimate right away, but the booking button stays disabled until the server confirms it.
- **409 means a conflict, and 422 means invalid input.** The client acts on the `code` field, never on the message text.
- **Dates are held for 15 minutes.** Unpaid dates count as available as soon as the hold ends, even before the scheduled cleanup runs.
- **English is the default, and Persian is one click away.** English uses the Gregorian calendar and US dollars at a fixed sample rate; Persian uses the Jalali calendar and toman. The API always stores ISO dates and toman, and its messages follow the `Accept-Language` header.
- **The client is the same in both setups.** The simulated server returns the same routes, status codes, and JSON; only the transport layer changes.

## Running it

Without PHP, using the simulated server:

```bash
cd frontend
npm install
npm run dev
```

With the real Laravel API (PHP 8.2 or later and Composer):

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

Tests:

```bash
cd backend && composer run check            # Pint, PHPStan, PHPUnit
cd frontend && npm test && npm run lint && npm run typecheck
npm run build:standalone && npm run check:seo   # rebuilds ../index.html
```

## Before using this in a real project

- Payment is a test flow. A real gateway must be verified on the server. The `demo-pay` route is not registered in production.
- The tests run on SQLite. The lock is written to work on MySQL and PostgreSQL too, but it should be tested there as well.
- The live demo is marked `noindex` because the villa is not real.

Photos are from [Pixabay](https://pixabay.com), and the photographers are listed in [credits.json](frontend/public/photos/credits.json). The Vazirmatn font is used under the OFL license.
