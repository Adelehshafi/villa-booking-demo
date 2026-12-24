# Villa Booking Demo

A villa reservation system that shows how double bookings happen and how to prevent them.

**[Open the live demo](https://adelehshafi.github.io/villa-booking-demo/)** · [Persian version](https://adelehshafi.github.io/villa-booking-demo/?lang=fa) · [Persian README](README.fa.md)

> **Status:** Client-side interactive demo. No live backend or payments connected. This repository also contains the Laravel API and its tests, which you can run locally. The villa, guests, and prices are made up.

![The villa page](docs/villa.jpg)

## The business problem

A double booking costs a host a refund, a bad review, and sometimes a guest with nowhere to stay. Other faults are quieter: a charge for the check-out day, a date that moves by one, or two bookings after a lost connection.

## Try it in 60 seconds

1. Open **System & Security Inspector** in the bottom bar, then **Failure simulator**.
2. Run **Simultaneous booking conflict** and watch the later request receive `409`. The other scenarios cover `401`, `403`, `419`, `422`, `429`, a price change, and a lost response.
3. Open the **Code diff** tab to compare the cause with the fix.
4. Select dates in the calendar and check the nightly prices and total.
5. Turn on **Host mode**, close a night, and check it in the guest calendar.
6. Press **FA**. The page becomes an Iranian listing with a Jalali calendar, tomans, and local payment names. Your dates and form stay.
7. Press **Ctrl+K** (or **⌘K**) for the command palette, or start the one-minute tour.

## Architecture and edge cases

The live page simulates the API. The Laravel code and tests below are in this repository.

| Problem or failure | How the demo handles it | Production pattern |
| --- | --- | --- |
| Two guests book the same nights | The later request gets `409` | Row lock plus a unique rule on property and night ([ConcurrentBookingTest.php](backend/tests/Feature/ConcurrentBookingTest.php)) |
| A lost connection creates two bookings | Every retry reuses one `Idempotency-Key` | First result stored on the server ([test](backend/tests/Feature/BookingApiTest.php)) |
| The check-out day is charged | Nights are a range that excludes check-out | Shared pricing cases for both sides ([test](backend/tests/Feature/PricingTest.php)) |
| The price changes before payment | A different total returns `409` | Server compares the expected total ([test](backend/tests/Feature/BookingApiTest.php)) |
| A script floods the booking form | The demo blocks it with `403` | A web server or firewall rule in front of the application |
| Price checks come too fast | The button counts down for `Retry-After` and tries again | Rate limits per type of request ([test](backend/tests/Feature/HostCalendarTest.php)) |
| An expired session clears the form | After `419`, the token is refreshed and the request repeated once | Same behaviour in the client ([test](frontend/tests/lib.test.ts)) |

`ConcurrentBookingTest.php` is the included concurrency reference test. It uses eight real PHP processes on SQLite. The lock is written for MySQL and PostgreSQL too, but it should also be tested there before production use.

## Flow

```text
Guest A --+                                 +--> 201 booked
          |                                 |
          +--> Lock villa --> Nights free? -+
          |                                 |
Guest B --+                                 +--> 409 choose other dates

Retry with the same Idempotency-Key --> the first result is returned
```

## Security, accessibility, and scope

| In this browser demo | Added by a production backend |
| --- | --- |
| API responses are simulated with the same routes and status codes | The Laravel API deployed with a production database |
| Payment is a test flow | A gateway verified on the server |
| Host mode is open for the demo | Real sign-in and permissions |
| Limits and session errors are simulated | Server rate limits, secret storage, and monitoring |

**Live self-audit** in the Inspector reads the open page and reports what it finds. It is not a certificate, and the demo has not had a formal accessibility or security audit.

## Local preview

1. Download the repository and open `index.html` in a browser. No build step is required.
2. To host it, publish the repository with GitHub Pages.

To run the real API (PHP 8.2 or later and Composer):

```bash
cd backend
composer run setup   # installs, migrates, and prints the sample host login
php artisan serve
composer run check   # code style, static analysis, and tests
```

To connect the front end, in another terminal:

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

## Credits

Photos are from [Pixabay](https://pixabay.com), with photographers listed in [credits.json](frontend/public/photos/credits.json). The Plus Jakarta Sans, JetBrains Mono, and Vazirmatn fonts are used under the OFL license.

## Related demos and contact

[Aurelia Atelier](https://adelehshafi.github.io/aurelia-atelier/?lang=en) applies booking to a clinic. [OmniSync Pro](https://adelehshafi.github.io/ecommerce-erp-sync-demo/) handles simultaneous sales, also with a Laravel back end.

To discuss a similar project, see [github.com/Adelehshafi](https://github.com/Adelehshafi).

## License

The code is available under the [MIT License](LICENSE). Photos and fonts keep their own licenses.
