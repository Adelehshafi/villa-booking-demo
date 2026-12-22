import { addDays, diffDays, nightsOf, todayInTehran, type IsoDate } from "../dates";
import { latinDigits } from "../format";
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

const VOUCHER: Voucher & { valid_until: IsoDate } = {
  code: "VILLA1405",
  percent: 10,
  max_discount: 2_000_000,
  valid_until: "2027-03-20",
};

type StoredBooking = Booking & { phone: string; fingerprint: string };
type Occupied = { by: "guest" | "host"; booking?: string };
type Rate = { price: number; kind: NightKind; label: string | null };
type Body = Record<string, unknown>;

class HttpFailure extends Error {
  constructor(
    readonly status: number,
    readonly body: Body,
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

export function createSimulator(options: { latency?: number; now?: () => Date } = {}) {
  const now = options.now ?? (() => new Date());
  const latency = options.latency ?? LATENCY_MS;
  const today = () => todayInTehran(now());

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
    rates.set("2027-02-11", { price: 8_900_000, kind: "holiday", label: "پیروزی انقلاب" });
    for (let day = 20; day <= 31; day++) rates.set(`2027-03-${day}`, { price: 9_800_000, kind: "holiday", label: "نوروز" });
    for (const offset of [3, 4, 5, 13, 14, 22, 23, 24, 36, 37, 48, 49, 50]) occupied.set(addDays(today(), offset), { by: "guest" });
  }

  const rateOf = (night: IsoDate): Rate =>
    rates.get(night) ??
    (isWeekendNight(night)
      ? { price: property.weekend_price, kind: "weekend", label: null }
      : { price: property.base_price, kind: "base", label: null });

  const describe = (date: IsoDate): CalendarNight => {
    const taken = occupied.get(date);
    return { date, ...rateOf(date), status: !taken ? "available" : taken.by === "host" ? "blocked" : "booked" };
  };

  function releaseExpiredHolds(): void {
    for (const booking of bookings.values()) {
      if (booking.status !== "held" || !booking.expires_at || Date.parse(booking.expires_at) > now().getTime()) continue;
      booking.status = "expired";
      for (const [night, taken] of occupied) if (taken.booking === booking.code) occupied.delete(night);
    }
  }

  const findVoucher = (value: unknown): Voucher | null =>
    typeof value === "string" && latinDigits(value).trim().toUpperCase() === VOUCHER.code && today() <= VOUCHER.valid_until ? VOUCHER : null;

  function validateStay(body: Body) {
    const { check_in: checkIn, check_out: checkOut, voucher } = body;
    const adults = Number(body.adults);
    const children = Number(body.children);
    const errors: Record<string, string> = {};

    if (!isDate(checkIn)) errors.check_in = "تاریخ ورود معتبر نیست.";
    else if (checkIn < today()) errors.check_in = "تاریخ ورود نمی‌تواند در گذشته باشد.";
    if (!isDate(checkOut)) errors.check_out = "تاریخ خروج معتبر نیست.";
    else if (isDate(checkIn) && checkOut <= checkIn) errors.check_out = "تاریخ خروج باید بعد از تاریخ ورود باشد.";
    else if (checkOut > addDays(today(), MAX_ADVANCE_DAYS)) errors.check_out = "رزرو برای این تاریخ هنوز باز نشده است.";
    if (!Number.isInteger(adults) || adults < 1) errors.adults = "تعداد بزرگسال معتبر نیست.";
    if (!Number.isInteger(children) || children < 0) errors.children = "تعداد کودک معتبر نیست.";
    if (Object.keys(errors).length) throw invalid(errors);

    const stay = { checkIn: checkIn as IsoDate, checkOut: checkOut as IsoDate };
    const nights = nightsOf(stay.checkIn, stay.checkOut);
    const capacity = property.base_capacity + property.max_extra_guests;
    const found = findVoucher(voucher);

    if (adults + children > capacity) errors.adults = `ظرفیت این ویلا حداکثر ${capacity} نفر است.`;
    if (nights.length > MAX_NIGHTS) errors.check_out = "مدت اقامت بیش از حد مجاز است.";
    else if (nights.length < PEAK_MIN_NIGHTS && nights.some((night) => ["weekend", "holiday"].includes(rateOf(night).kind)))
      errors.check_out = `در آخر هفته و تعطیلات حداقل اقامت ${PEAK_MIN_NIGHTS} شب است.`;
    if (voucher && !found) errors.voucher = "کد تخفیف نامعتبر یا منقضی است.";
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
    const phone = typeof body.guest_phone === "string" ? latinDigits(body.guest_phone.trim()) : "";
    const errors: Record<string, string> = {};
    if (name.length < 3) errors.guest_name = "نام و نام خانوادگی را کامل وارد کنید.";
    if (!/^09\d{9}$/.test(phone)) errors.guest_phone = "شمارهٔ موبایل باید مثل ۰۹۱۲۳۴۵۶۷۸۹ باشد.";
    if (!key) errors.idempotency_key = "سربرگ Idempotency-Key ارسال نشده یا معتبر نیست.";
    if (Object.keys(errors).length || !key) throw invalid(errors);

    const fingerprint = JSON.stringify([stay.checkIn, stay.checkOut, stay.adults, stay.children, stay.voucher?.code, name, phone, body.expected_total]);
    const earlier = bookings.get(byKey.get(key) ?? "");
    if (earlier) {
      if (earlier.fingerprint !== fingerprint)
        throw new HttpFailure(422, { code: "IDEMPOTENCY_KEY_REUSED", message: "این شناسهٔ درخواست قبلاً برای رزرو دیگری استفاده شده است." });
      return [200, { data: publicBooking(earlier) }];
    }

    releaseExpiredHolds();
    const conflicts = stay.nights.filter((night) => occupied.has(night));
    if (conflicts.length)
      throw new HttpFailure(409, {
        code: "DATES_UNAVAILABLE",
        message: "این تاریخ چند لحظه پیش توسط مهمان دیگری رزرو شد.",
        conflicting_nights: conflicts,
      });

    const quote = quoteFor(stay);
    if (quote.grand_total !== body.expected_total)
      throw new HttpFailure(409, {
        code: "PRICE_CHANGED",
        message: "قیمت این تاریخ تغییر کرده است. لطفاً مبلغ جدید را بررسی کنید.",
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
    if (!booking || booking.phone !== latinDigits(String(body.guest_phone ?? ""))) throw new HttpFailure(404, { message: "Not Found" });
    releaseExpiredHolds();
    if (booking.status === "expired") throw new HttpFailure(410, { code: "HOLD_EXPIRED", message: "مهلت ۱۵ دقیقه‌ای پرداخت تمام شده است." });
    booking.status = "confirmed";
    booking.expires_at = null;
    return [200, { data: publicBooking(booking) }];
  }

  const validPrice = (value: unknown): value is number =>
    typeof value === "number" && Number.isInteger(value) && value >= 100_000 && value <= 1_000_000_000;

  function updateNight(night: string, body: Body): [number, Body] {
    if (!isDate(night) || night < today()) throw invalid({ night: "این تاریخ قابل تغییر نیست." });
    const taken = occupied.get(night);
    if (typeof body.blocked === "boolean") {
      if (taken?.by === "guest") throw new HttpFailure(409, { code: "NIGHT_BOOKED", message: "این شب رزرو مهمان دارد و قابل تغییر نیست." });
      if (body.blocked) occupied.set(night, { by: "host" });
      else occupied.delete(night);
    }
    if (body.price === null) {
      if (rates.get(night)?.kind === "custom") rates.delete(night);
    } else if (body.price !== undefined) {
      if (!validPrice(body.price)) throw invalid({ price: "قیمت باید بین ۱۰۰ هزار تا ۱ میلیارد تومان باشد." });
      const existing = rates.get(night);
      rates.set(night, { price: body.price, kind: existing?.kind ?? "custom", label: existing?.label ?? null });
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
      throw new HttpFailure(419, { code: "CSRF_TOKEN_EXPIRED", message: "توکن امنیتی منقضی شده است." });

    const rest = path.replace("/api/v1/", "");
    if (method === "GET" && rest === `properties/${property.code}`) return [200, { data: { ...property } }];
    if (method === "GET" && rest === `properties/${property.code}/availability`) {
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      if (!isDate(from) || !isDate(to) || to < from) throw invalid({ to: "بازهٔ تاریخ معتبر نیست." });
      releaseExpiredHolds();
      return [200, { data: Array.from({ length: diffDays(from, to) + 1 }, (_, i) => describe(addDays(from, i))) }];
    }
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
        if (!validPrice(body.weekend_price)) throw invalid({ weekend_price: "قیمت باید بین ۱۰۰ هزار تا ۱ میلیارد تومان باشد." });
        property.weekend_price = body.weekend_price;
        return [200, { data: { ...property } }];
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
      try {
        [status, body] = route(init.method ?? "GET", url, new Headers(init.headers), init.body ? JSON.parse(String(init.body)) : {});
      } catch (error) {
        if (!(error instanceof HttpFailure)) throw error;
        ({ status, body } = error);
      }

      // The work is done, but the answer never reaches the browser.
      if (loseNextReply && url.pathname.endsWith("/reserve") && status === 201) {
        loseNextReply = false;
        throw new TypeError("Failed to fetch");
      }
      return new Response(body === null ? null : JSON.stringify(body), { status });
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
        serverToken = "rotated";
      },
      expireHostSession: () => {
        hostSession = false;
      },
      loseNextReply: () => {
        loseNextReply = true;
      },
    },
  };
}

export type Simulator = ReturnType<typeof createSimulator>;
