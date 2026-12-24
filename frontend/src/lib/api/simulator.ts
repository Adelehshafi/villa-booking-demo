import { addDays, diffDays, nightsOf, todayIn, type IsoDate } from "../dates";
import { isPhone, latinDigits, normalizePhone, phoneError } from "../format";
import { T } from "../lang";
import { IRAN, type Market } from "../market";
import { calculateQuote, isWeekendNight } from "../pricing";
import { SAMPLE_PROPERTY } from "../sample-property";
import { MAX_NIGHTS, PEAK_MIN_NIGHTS } from "../stay";
import type { Booking, CalendarNight, NightKind, Voucher } from "../types";
import type { Transport } from "./client";

/**
 * A stand-in for the Laravel API in /backend, so the demo runs on static hosting.
 *
 * It is a server, not a set of canned answers: it keeps its own state, returns real
 * `Response` objects with the same paths, status codes and JSON as Laravel, and the
 * API client cannot tell the difference. Failures are produced by changing its state.
 */

const LATENCY_MS = 180;
const MAX_ADVANCE_DAYS = 180;
const HOLD_MINUTES = 15;

/** One discount with a code for each language, so that a code survives a change of language. */
const VOUCHER = { codes: ["VILLA1405", "STAY10"], percent: 10, max_discount: 2_000_000 };

const LIMIT_SECONDS = 8;
const TRIES_PER_ADDRESS = 5;

type StoredBooking = Booking & { phone: string; fingerprint: string };
type Occupied = { by: "guest" | "host"; booking?: string };
type Rate = { price: number; kind: NightKind; label: (() => string) | null };
type Body = Record<string, unknown>;

class HttpFailure extends Error {
  constructor(
    readonly status: number,
    readonly body: Body,
    readonly headers: Record<string, string> = {},
  ) {
    super(String(status));
  }
}

const invalid = (errors: Record<string, string>): HttpFailure =>
  new HttpFailure(422, {
    message: Object.values(errors)[0],
    errors: Object.fromEntries(Object.entries(errors).map(([field, message]) => [field, [message]])),
  });

const isDate = (value: unknown): value is IsoDate =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && addDays(value, 0) === value;

export function createSimulator(options: { latency?: number; now?: () => Date; market?: () => Market } = {}) {
  const now = options.now ?? (() => new Date());
  const latency = options.latency ?? LATENCY_MS;
  /** Read with every request, because the page can change its language at any time. */
  const market = options.market ?? (() => IRAN);
  const today = () => todayIn(market().timeZone, now());

  const property = { ...SAMPLE_PROPERTY };
  const rates = new Map<IsoDate, Rate>();
  const occupied = new Map<IsoDate, Occupied>();
  const bookings = new Map<string, StoredBooking>();
  const byKey = new Map<string, string>();

  let csrfSerial = 0;
  let serverToken = "";
  let browserToken: string | null = null;
  let hostSession = false;
  let loseNextReply = false;
  let limitedUntil = 0;
  /** Order attempts of a script, or null when nobody is attacking. */
  let attack: number | null = null;
  let requests = 0;

  /**
   * The same sample data as database/seeders/DatabaseSeeder.php. It depends on today's
   * date, so it runs with the first request: reading the clock while React renders
   * would freeze the build date into the HTML.
   */
  let seeded = false;
  function seed(): void {
    if (seeded) return;
    seeded = true;
    for (const offset of [3, 4, 5, 13, 14, 22, 23, 24, 36, 37, 48, 49, 50]) occupied.set(addDays(today(), offset), { by: "guest" });
  }

  function rateOf(night: IsoDate): Rate {
    const changed = rates.get(night);
    if (changed) return changed;
    const holiday = market().holiday(night);
    if (holiday) return { ...holiday, kind: "holiday" };
    return isWeekendNight(night, market().weekendNights) ? { price: property.weekend_price, kind: "weekend", label: null } : { price: property.base_price, kind: "base", label: null };
  }

  const describe = (date: IsoDate): CalendarNight => {
    const taken = occupied.get(date);
    const { price, kind, label } = rateOf(date);
    return { date, price, kind, label: label && label(), status: !taken ? "available" : taken.by === "host" ? "blocked" : "booked" };
  };

  function releaseExpiredHolds(): void {
    for (const booking of bookings.values()) {
      if (booking.status !== "held" || !booking.expires_at || Date.parse(booking.expires_at) > now().getTime()) continue;
      booking.status = "expired";
      for (const [night, taken] of occupied) if (taken.booking === booking.code) occupied.delete(night);
    }
  }

  function findVoucher(value: unknown): Voucher | null {
    const code = typeof value === "string" ? latinDigits(value).trim().toUpperCase() : "";
    return VOUCHER.codes.includes(code) ? { code, percent: VOUCHER.percent, max_discount: VOUCHER.max_discount } : null;
  }

  function validateStay(body: Body) {
    const { check_in: checkIn, check_out: checkOut, voucher } = body;
    const adults = Number(body.adults);
    const children = Number(body.children);
    const errors: Record<string, string> = {};

    if (!isDate(checkIn)) errors.check_in = T("The check-in date is not valid.", "تاریخ ورود معتبر نیست.");
    else if (checkIn < today()) errors.check_in = T("The check-in date can’t be in the past.", "تاریخ ورود نمی‌تواند در گذشته باشد.");
    if (!isDate(checkOut)) errors.check_out = T("The check-out date is not valid.", "تاریخ خروج معتبر نیست.");
    else if (isDate(checkIn) && checkOut <= checkIn) errors.check_out = T("The check-out date must be after the check-in date.", "تاریخ خروج باید بعد از تاریخ ورود باشد.");
    else if (checkOut > addDays(today(), MAX_ADVANCE_DAYS)) errors.check_out = T("Bookings are not open for this date yet.", "رزرو برای این تاریخ هنوز باز نشده است.");
    if (!Number.isInteger(adults) || adults < 1) errors.adults = T("The number of adults is not valid.", "تعداد بزرگسال معتبر نیست.");
    if (!Number.isInteger(children) || children < 0) errors.children = T("The number of children is not valid.", "تعداد کودک معتبر نیست.");
    if (Object.keys(errors).length) throw invalid(errors);

    const stay = { checkIn: checkIn as IsoDate, checkOut: checkOut as IsoDate };
    const nights = nightsOf(stay.checkIn, stay.checkOut);
    const capacity = property.base_capacity + property.max_extra_guests;
    const found = findVoucher(voucher);

    if (adults + children > capacity) errors.adults = T(`This villa sleeps up to ${capacity} guests.`, `ظرفیت این ویلا حداکثر ${capacity} نفر است.`);
    if (nights.length > MAX_NIGHTS) errors.check_out = T("The stay is longer than allowed.", "مدت اقامت بیش از حد مجاز است.");
    else if (nights.length < PEAK_MIN_NIGHTS && nights.some((night) => ["weekend", "holiday"].includes(rateOf(night).kind)))
      errors.check_out = T(`Weekend and holiday stays have a ${PEAK_MIN_NIGHTS}-night minimum.`, `در آخر هفته و تعطیلات حداقل اقامت ${PEAK_MIN_NIGHTS} شب است.`);
    if (voucher && !found) errors.voucher = T("This discount code is invalid or has expired.", "کد تخفیف نامعتبر یا منقضی است.");
    if (Object.keys(errors).length) throw invalid(errors);

    return { ...stay, nights, adults, children, voucher: found };
  }

  const quoteFor = (stay: ReturnType<typeof validateStay>) =>
    calculateQuote(property, stay.checkIn, stay.checkOut, stay.adults + stay.children, stay.voucher, rateOf);

  const publicBooking = ({ code, status, check_in, check_out, adults, children, quote, expires_at }: StoredBooking): Booking => ({
    code, status, check_in, check_out, adults, children, quote, expires_at,
  });

  function reserve(body: Body, key: string | null): [number, Body] {
    const stay = validateStay(body);
    const name = typeof body.guest_name === "string" ? body.guest_name.trim() : "";
    const phone = typeof body.guest_phone === "string" ? normalizePhone(body.guest_phone) : "";
    const errors: Record<string, string> = {};
    if (name.length < 3) errors.guest_name = T("Enter your full name.", "نام و نام خانوادگی را کامل وارد کنید.");
    if (!isPhone(phone)) errors.guest_phone = phoneError();
    if (!key) errors.idempotency_key = T("The Idempotency-Key header is missing or not valid.", "سربرگ Idempotency-Key ارسال نشده یا معتبر نیست.");
    if (Object.keys(errors).length || !key) throw invalid(errors);

    const fingerprint = JSON.stringify([stay.checkIn, stay.checkOut, stay.adults, stay.children, stay.voucher?.code, name, phone, body.expected_total]);
    const earlier = bookings.get(byKey.get(key) ?? "");
    if (earlier) {
      if (earlier.fingerprint !== fingerprint)
        throw new HttpFailure(422, { code: "IDEMPOTENCY_KEY_REUSED", message: T("This request key has already been used for another booking.", "این شناسهٔ درخواست قبلاً برای رزرو دیگری استفاده شده است.") });
      return [200, { data: publicBooking(earlier) }];
    }

    releaseExpiredHolds();
    const conflicts = stay.nights.filter((night) => occupied.has(night));
    if (conflicts.length)
      throw new HttpFailure(409, {
        code: "DATES_UNAVAILABLE",
        message: T("Another guest booked these dates a moment ago.", "این تاریخ چند لحظه پیش توسط مهمان دیگری رزرو شد."),
        conflicting_nights: conflicts,
      });

    const quote = quoteFor(stay);
    if (quote.grand_total !== body.expected_total)
      throw new HttpFailure(409, {
        code: "PRICE_CHANGED",
        message: T("The price for these dates has changed. Please review the new total.", "قیمت این تاریخ تغییر کرده است. لطفاً مبلغ جدید را بررسی کنید."),
        current_total: quote.grand_total,
      });

    const booking: StoredBooking = {
      code: `BK-${94281 + bookings.size}`,
      status: "held",
      check_in: stay.checkIn,
      check_out: stay.checkOut,
      adults: stay.adults,
      children: stay.children,
      quote,
      expires_at: new Date(now().getTime() + HOLD_MINUTES * 60_000).toISOString(),
      phone,
      fingerprint,
    };
    bookings.set(booking.code, booking);
    byKey.set(key, booking.code);
    for (const night of stay.nights) occupied.set(night, { by: "guest", booking: booking.code });

    return [201, { data: publicBooking(booking) }];
  }

  function pay(code: string, body: Body): [number, Body] {
    const booking = bookings.get(code);
    if (!booking || booking.phone !== normalizePhone(String(body.guest_phone ?? ""))) throw new HttpFailure(404, { message: "Not Found" });
    releaseExpiredHolds();
    if (booking.status === "expired") throw new HttpFailure(410, { code: "HOLD_EXPIRED", message: T("The 15-minute payment window has ended.", "مهلت ۱۵ دقیقه‌ای پرداخت تمام شده است.") });
    booking.status = "confirmed";
    booking.expires_at = null;
    return [200, { data: publicBooking(booking) }];
  }

  const validPrice = (value: unknown): value is number =>
    typeof value === "number" && Number.isInteger(value) && value >= 100_000 && value <= 1_000_000_000;

  function updateNight(night: string, body: Body): [number, Body] {
    if (!isDate(night) || night < today()) throw invalid({ night: T("This date can’t be changed.", "این تاریخ قابل تغییر نیست.") });
    const taken = occupied.get(night);
    if (typeof body.blocked === "boolean") {
      if (taken?.by === "guest") throw new HttpFailure(409, { code: "NIGHT_BOOKED", message: T("This night is booked by a guest and can’t be changed.", "این شب رزرو مهمان دارد و قابل تغییر نیست.") });
      if (body.blocked) occupied.set(night, { by: "host" });
      else occupied.delete(night);
    }
    if (body.price === null) {
      if (rates.get(night)?.kind === "custom") rates.delete(night);
    } else if (body.price !== undefined) {
      if (!validPrice(body.price)) throw invalid({ price: T("The price must be between $4 and $40,000.", "قیمت باید بین ۱۰۰ هزار تا ۱ میلیارد تومان باشد.") });
      const { kind, label } = rateOf(night);
      rates.set(night, { price: body.price, kind: kind === "holiday" ? kind : "custom", label });
    }
    return [200, { data: describe(night) }];
  }

  function route(method: string, url: URL, headers: Headers, body: Body): [number, Body | null] {
    const path = url.pathname;

    if (path === "/sanctum/csrf-cookie") {
      serverToken = `eyJpdiI6${(++csrfSerial * 7919).toString(36).padStart(6, "0")}sim`;
      browserToken = serverToken;
      return [204, null];
    }
    if (method !== "GET" && headers.get("X-XSRF-TOKEN") !== serverToken)
      throw new HttpFailure(419, { code: "CSRF_TOKEN_EXPIRED", message: T("The security token has expired.", "توکن امنیتی منقضی شده است.") });

    const rest = path.replace("/api/v1/", "");
    if (method === "GET" && rest === `properties/${property.code}`) return [200, { data: { ...property, ...market().place } }];
    if (method === "GET" && rest === `properties/${property.code}/availability`) {
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      if (!isDate(from) || !isDate(to) || to < from) throw invalid({ to: T("The date range is not valid.", "بازهٔ تاریخ معتبر نیست.") });
      releaseExpiredHolds();
      return [200, { data: Array.from({ length: diffDays(from, to) + 1 }, (_, i) => describe(addDays(from, i))) }];
    }
    if (method === "POST" && rest === "bookings/calculate-price" && limitedUntil > now().getTime())
      throw new HttpFailure(429, { message: "Too Many Attempts." }, { "Retry-After": String(Math.ceil((limitedUntil - now().getTime()) / 1000)) });
    // This guard stands in for a rule of the web server. It is not part of the Laravel code.
    if (attack !== null && rest === "bookings/reserve" && ++attack > TRIES_PER_ADDRESS)
      throw new HttpFailure(403, { code: "BOT_BLOCKED", message: T("Too many booking attempts from this address.", "از این نشانی بیش از حد درخواست رزرو فرستاده شده است.") });
    if (method === "POST" && rest === "bookings/calculate-price") return [200, { data: quoteFor(validateStay(body)) }];
    if (method === "POST" && rest === "bookings/reserve") return reserve(body, headers.get("Idempotency-Key"));

    const payment = rest.match(/^bookings\/([^/]+)\/demo-pay$/);
    if (method === "POST" && payment) return pay(payment[1], body);

    if (method === "POST" && rest === "host/session") {
      hostSession = true;
      return [204, null];
    }
    if (rest.startsWith("host/")) {
      if (!hostSession) throw new HttpFailure(401, { message: "Unauthenticated." });
      if (method === "PATCH" && rest === `host/properties/${property.code}/rates`) {
        if (!validPrice(body.weekend_price)) throw invalid({ weekend_price: T("The price must be between $4 and $40,000.", "قیمت باید بین ۱۰۰ هزار تا ۱ میلیارد تومان باشد.") });
        property.weekend_price = body.weekend_price;
        return [200, { data: { ...property, ...market().place } }];
      }
      const night = rest.match(/\/nights\/([^/]+)$/);
      if (method === "PATCH" && night) return updateNight(night[1], body);
    }
    throw new HttpFailure(404, { message: "Not Found" });
  }

  const wait = (ms: number, signal?: AbortSignal | null) =>
    new Promise<void>((resolve, reject) => {
      const abort = () => {
        clearTimeout(timer);
        reject(signal?.reason);
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", abort);
        resolve();
      }, ms);
      if (signal?.aborted) abort();
      else signal?.addEventListener("abort", abort, { once: true });
    });

  const transport: Transport = {
    readCsrfToken: () => browserToken,
    fetch: async (path, init) => {
      requests += 1;
      seed();
      await wait(latency === 0 ? 0 : latency + ((requests * 37) % 60) - 30, init.signal);

      const url = new URL(path, "https://simulator.invalid");
      let status: number;
      let body: Body | null;
      let headers: Record<string, string> = {};
      try {
        [status, body] = route(init.method ?? "GET", url, new Headers(init.headers), init.body ? JSON.parse(String(init.body)) : {});
      } catch (error) {
        if (!(error instanceof HttpFailure)) throw error;
        ({ status, body, headers } = error);
      }

      // The work is done, but the answer never reaches the browser.
      if (loseNextReply && url.pathname.endsWith("/reserve") && status === 201) {
        loseNextReply = false;
        throw new TypeError("Failed to fetch");
      }
      return new Response(body === null ? null : JSON.stringify(body), { status, headers });
    },
  };

  return {
    transport,
    /** Changes behind the client's back, as other people and time would cause them. */
    scenarios: {
      anotherGuestBooks: (checkIn: IsoDate, checkOut: IsoDate) => {
        for (const night of nightsOf(checkIn, checkOut)) if (!occupied.has(night)) occupied.set(night, { by: "guest" });
      },
      hostRaisesPrice: (night: IsoDate) => {
        const current = rateOf(night);
        rates.set(night, { ...current, kind: current.kind === "base" ? "custom" : current.kind, price: current.price + 500_000 });
      },
      expireCsrfToken: () => {
        // Even before the first request, the browser then holds a token the server no longer accepts.
        browserToken ??= "expired";
        serverToken = "rotated";
      },
      expireHostSession: () => {
        hostSession = false;
      },
      loseNextReply: () => {
        loseNextReply = true;
      },
      limitRequests: () => {
        limitedUntil = now().getTime() + LIMIT_SECONDS * 1000;
      },
      setAttack: (active: boolean) => {
        attack = active ? 0 : null;
      },
    },
  };
}

export type Simulator = ReturnType<typeof createSimulator>;
