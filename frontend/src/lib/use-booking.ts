"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, createApiClient, NetworkError, type Exchange, type FieldErrors, type Transport } from "./api/client";
import type { Simulator } from "./api/simulator";
import { addDays, diffDays, todayInTehran, type IsoDate } from "./dates";
import { jalaliText, latinDigits, toman } from "./format";
import { calculateQuote } from "./pricing";
import { checkRange, EMPTY_RANGE, nearestAlternative, selectDay, type Calendar, type Range, type RangeProblem } from "./stay";
import type { Booking, CalendarNight, Property, Quote, ReserveInput } from "./types";

export const PROPERTY_CODE = "VB-804";
const ADVANCE_DAYS = 180;
const QUOTE_DELAY_MS = 220;
const LOG_LIMIT = 40;

export type Guests = { adults: number; children: number };
export type GuestForm = { name: string; phone: string };
export type Toast = {
  id: number;
  tone: "info" | "success" | "warning" | "error";
  title: string;
  text?: string;
  action?: { label: string; run: () => void };
};
export type ScenarioName = "race" | "validation" | "csrf" | "session" | "price" | "lost";
type Loaded = { today: IsoDate; property: Property; calendar: Calendar };
export type ReserveResult = { ok: true } | { ok: false; fields: FieldErrors };

const PROBLEM_TEXT: Record<RangeProblem, string> = {
  order: "تاریخ خروج باید بعد از تاریخ ورود باشد.",
  occupied: "یک یا چند شب از این بازه پر است. تاریخ دیگری را انتخاب کنید.",
  minimum: "در آخر هفته و تعطیلات حداقل اقامت ۲ شب است. تاریخ خروج را دیرتر انتخاب کنید.",
  maximum: "حداکثر مدت اقامت ۳۰ شب است.",
};

const SAMPLE_GUEST: GuestForm = { name: "مهمان نمونه", phone: "09120000000" };

const toCalendar = (days: CalendarNight[]): Calendar => new Map(days.map((day) => [day.date, day]));
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : "خطای ناشناخته");

export function useBooking(transport: Transport, simulator: Simulator | null) {
  const [log, setLog] = useState<Exchange[]>([]);
  const [api] = useState(() => createApiClient(transport, (exchange) => setLog((items) => [exchange, ...items].slice(0, LOG_LIMIT))));

  const [property, setProperty] = useState<Property | null>(null);
  const [calendar, setCalendar] = useState<Calendar | null>(null);
  const [today, setToday] = useState<IsoDate | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);

  const [range, setRange] = useState<Range>(EMPTY_RANGE);
  const [notice, setNotice] = useState<string | null>(null);
  const [flashed, setFlashed] = useState<ReadonlySet<IsoDate>>(new Set());
  const [guests, setGuests] = useState<Guests>({ adults: 2, children: 0 });
  const [voucher, setVoucher] = useState<string | null>(null);
  const [form, setForm] = useState<GuestForm>({ name: "", phone: "" });

  const [confirmedQuote, setConfirmedQuote] = useState<{ key: string; quote: Quote } | null>(null);
  const [quoteError, setQuoteError] = useState<{ key: string; message: string } | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [hostMode, setHostMode] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const afterLogin = useRef<{ resolve: () => void; reject: (reason: Error) => void } | null>(null);

  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const attempt = useRef<{ payload: string; key: string } | null>(null);

  const dismissToast = useCallback((id: number) => setToasts((items) => items.filter((item) => item.id !== id)), []);
  const showToast = useCallback((toast: Omit<Toast, "id">) => {
    toastId.current += 1;
    const id = toastId.current;
    setToasts((items) => [...items.slice(-1), { ...toast, id }]);
  }, []);

  /** A refreshed calendar may make the current selection impossible. */
  const applyCalendar = useCallback((next: Calendar) => {
    setCalendar(next);
    setRevision((value) => value + 1);
    setRange((current) =>
      (current.checkIn && current.checkOut && checkRange(next, current.checkIn, current.checkOut)) ||
      (current.checkIn && !current.checkOut && next.get(current.checkIn)?.status !== "available")
        ? EMPTY_RANGE
        : current,
    );
  }, []);

  const fetchVilla = useCallback(async (): Promise<Loaded> => {
    const now = todayInTehran();
    const [villa, days] = await Promise.all([
      api.property(PROPERTY_CODE),
      api.availability(PROPERTY_CODE, now, addDays(now, ADVANCE_DAYS)),
    ]);
    return { today: now, property: villa, calendar: toCalendar(days) };
  }, [api]);

  const applyVilla = useCallback(
    (loaded: Loaded): Loaded => {
      setProperty(loaded.property);
      setToday(loaded.today);
      applyCalendar(loaded.calendar);
      setLoadError(false);
      return loaded;
    },
    [applyCalendar],
  );

  const load = useCallback(() => fetchVilla().then(applyVilla), [fetchVilla, applyVilla]);

  useEffect(() => {
    let active = true;
    fetchVilla()
      .then((loaded) => active && applyVilla(loaded))
      .catch(() => active && setLoadError(true));
    return () => {
      active = false;
    };
  }, [fetchVilla, applyVilla]);

  // --- Price: instant estimate, then the server's answer -----------------------

  const totalGuests = guests.adults + guests.children;
  const quoteKey = range.checkIn && range.checkOut ? [range.checkIn, range.checkOut, guests.adults, guests.children, voucher, revision].join("|") : null;

  const estimate = useMemo(() => {
    if (!property || !calendar || !range.checkIn || !range.checkOut) return null;
    return calculateQuote(property, range.checkIn, range.checkOut, totalGuests, null, (night) => calendar.get(night) ?? { price: property.base_price, kind: "base" });
  }, [property, calendar, range, totalGuests]);

  useEffect(() => {
    const { checkIn, checkOut } = range;
    if (!quoteKey || !checkIn || !checkOut) return;

    // Aborting on cleanup means a slow old answer can never overwrite a newer one.
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api
        .calculatePrice({ property_code: PROPERTY_CODE, check_in: checkIn, check_out: checkOut, ...guests, voucher }, controller.signal)
        .then((quote) => {
          setConfirmedQuote({ key: quoteKey, quote });
          setQuoteError(null);
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) setQuoteError({ key: quoteKey, message: messageOf(error) });
        });
    }, QUOTE_DELAY_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [api, quoteKey, range, guests, voucher]);

  const quoteIsConfirmed = quoteKey !== null && confirmedQuote?.key === quoteKey;
  const quote = quoteIsConfirmed ? confirmedQuote.quote : estimate;

  const applyVoucher = useCallback(
    async (code: string): Promise<string | null> => {
      if (!range.checkIn || !range.checkOut) return "ابتدا تاریخ اقامت را انتخاب کنید.";
      try {
        const result = await api.calculatePrice({ property_code: PROPERTY_CODE, check_in: range.checkIn, check_out: range.checkOut, ...guests, voucher: code });
        setVoucher(result.voucher);
        return null;
      } catch (error) {
        return error instanceof ApiError ? (error.fields.voucher?.[0] ?? error.message) : messageOf(error);
      }
    },
    [api, range, guests],
  );

  // --- Date selection ----------------------------------------------------------

  const pickDay = useCallback(
    (day: IsoDate) => {
      if (!calendar) return;
      const next = selectDay(calendar, range, day);
      setRange(next.range);
      setNotice(next.problem ? PROBLEM_TEXT[next.problem] : null);
    },
    [calendar, range],
  );

  const chooseRange = useCallback((checkIn: IsoDate, checkOut: IsoDate) => {
    setRange({ checkIn, checkOut });
    setNotice(null);
    document.getElementById("calendar")?.scrollIntoView({ block: "center" });
  }, []);

  const clearRange = useCallback(() => {
    setRange(EMPTY_RANGE);
    setNotice(null);
  }, []);

  // --- Reservation -------------------------------------------------------------

  const reserve = useCallback(
    async (input: Omit<ReserveInput, "property_code">): Promise<ReserveResult> => {
      const body: ReserveInput = { property_code: PROPERTY_CODE, ...input, guest_phone: latinDigits(input.guest_phone.trim()) };

      // The same request keeps its key, so pressing the button again after an error is safe.
      const payload = JSON.stringify(body);
      if (attempt.current?.payload !== payload) attempt.current = { payload, key: crypto.randomUUID() };

      try {
        const created = await api.reserve(body, attempt.current.key);
        attempt.current = null;
        setBooking(created);
        setCheckoutOpen(true);
        void load().catch(() => undefined);
        return { ok: true };
      } catch (error) {
        if (error instanceof ApiError && error.code === "DATES_UNAVAILABLE") {
          attempt.current = null;
          const nights = (error.body.conflicting_nights as IsoDate[] | undefined) ?? [];
          setCheckoutOpen(false);
          setFlashed(new Set(nights));
          setTimeout(() => setFlashed(new Set()), 4000);

          const fresh = await load().catch(() => null);
          const length = diffDays(input.check_in, input.check_out);
          const other = fresh && nearestAlternative(fresh.calendar, input.check_in, length);
          document.getElementById("calendar")?.scrollIntoView({ block: "center" });
          showToast({
            tone: "warning",
            title: error.message,
            text: `تقویم به‌روز شد و مشخصات شما محفوظ است.${other ? ` نزدیک‌ترین تاریخ خالی: ${jalaliText(other.checkIn)} تا ${jalaliText(other.checkOut)}.` : ""}`,
            action: other ? { label: "انتخاب این تاریخ", run: () => chooseRange(other.checkIn, other.checkOut) } : undefined,
          });
          return { ok: false, fields: {} };
        }

        if (error instanceof ApiError && error.code === "PRICE_CHANGED") {
          attempt.current = null;
          await load().catch(() => null);
          showToast({
            tone: "warning",
            title: "قیمت تغییر کرد؛ مبلغی کسر نشد",
            text: `مبلغ قبلی ${toman(input.expected_total)} بود و مبلغ جدید ${toman(Number(error.body.current_total))} است. اگر موافقید دوباره ادامه دهید.`,
          });
          return { ok: false, fields: {} };
        }

        if (error instanceof ApiError && error.status === 422) return { ok: false, fields: error.fields };
        showToast({
          tone: "error",
          title: "رزرو انجام نشد",
          text: error instanceof NetworkError ? "اتصال اینترنت را بررسی کنید و دوباره بزنید؛ رزرو تکراری ثبت نمی‌شود." : messageOf(error),
        });
        return { ok: false, fields: {} };
      }
    },
    [api, load, showToast, chooseRange],
  );

  const submitCheckout = useCallback(async (): Promise<ReserveResult> => {
    if (!range.checkIn || !range.checkOut || !quote || !quoteIsConfirmed) return { ok: false, fields: {} };
    return reserve({
      check_in: range.checkIn,
      check_out: range.checkOut,
      ...guests,
      voucher,
      guest_name: form.name,
      guest_phone: form.phone,
      expected_total: quote.grand_total,
    });
  }, [range, quote, quoteIsConfirmed, reserve, guests, voucher, form]);

  // The simulated scenarios may run with an empty form and then use the sample guest.
  const bookingPhone = useRef(SAMPLE_GUEST.phone);
  useEffect(() => {
    bookingPhone.current = latinDigits(form.phone.trim()) || SAMPLE_GUEST.phone;
  }, [form.phone]);

  const expireBooking = useCallback(() => {
    setBooking((current) => (current?.status === "held" ? { ...current, status: "expired" } : current));
    void load().catch(() => undefined);
  }, [load]);

  const pay = useCallback(async () => {
    if (!booking) return;
    try {
      setBooking(await api.pay(booking.code, bookingPhone.current));
    } catch (error) {
      if (error instanceof ApiError && error.code === "HOLD_EXPIRED") expireBooking();
      else showToast({ tone: "error", title: "پرداخت آزمایشی انجام نشد", text: messageOf(error) });
    }
  }, [api, booking, expireBooking, showToast]);

  const closeCheckout = useCallback(() => {
    setCheckoutOpen(false);
    setBooking((current) => (current?.status === "held" ? current : null));
  }, []);

  // --- Host mode ---------------------------------------------------------------

  /** Runs a host request; if the session has ended, asks for login and continues where it stopped. */
  const asHost = useCallback(async <T,>(run: () => Promise<T>): Promise<T> => {
    try {
      return await run();
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
      setLoginOpen(true);
      await new Promise<void>((resolve, reject) => {
        afterLogin.current = { resolve, reject };
      });
      return run();
    }
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      try {
        await api.hostLogin(email, password);
      } catch (error) {
        return error instanceof ApiError ? (error.fields.email?.[0] ?? error.message) : messageOf(error);
      }
      setLoginOpen(false);
      afterLogin.current?.resolve();
      afterLogin.current = null;
      return null;
    },
    [api],
  );

  const cancelLogin = useCallback(() => {
    setLoginOpen(false);
    afterLogin.current?.reject(new Error("بدون ورود میزبان، این تغییر ذخیره نشد."));
    afterLogin.current = null;
  }, []);

  const toggleHostMode = useCallback(() => {
    const next = !hostMode;
    setHostMode(next);
    setNotice(null);
    if (next && simulator) void api.hostLogin("host@example.com", "demo").catch(() => undefined);
    if (next) document.getElementById("calendar")?.scrollIntoView({ block: "start" });
  }, [api, hostMode, simulator]);

  const updateNight = useCallback(
    async (night: IsoDate, change: { blocked?: boolean; price?: number | null }) => {
      const before = calendar?.get(night);
      if (!calendar || !before) return;

      // Optimistic: show the change now, and put the old value back if the server refuses.
      if (change.blocked !== undefined)
        applyCalendar(new Map(calendar).set(night, { ...before, status: change.blocked ? "blocked" : "available" }));

      const settle = (value: CalendarNight) => {
        setCalendar((current) => (current ? new Map(current).set(night, value) : current));
        setRevision((n) => n + 1);
      };

      try {
        settle(await asHost(() => api.updateNight(PROPERTY_CODE, night, change)));
        showToast({ tone: "success", title: `${jalaliText(night)} به‌روز شد`, text: "تقویم مهمان همین حالا همین وضعیت را نشان می‌دهد." });
      } catch (error) {
        settle(before);
        showToast({ tone: "error", title: "تغییر ذخیره نشد", text: messageOf(error) });
      }
    },
    [api, asHost, applyCalendar, calendar, showToast],
  );

  const updateWeekendPrice = useCallback(
    async (price: number) => {
      try {
        await asHost(() => api.updateWeekendPrice(PROPERTY_CODE, price));
        await load();
        showToast({ tone: "success", title: "نرخ آخر هفته تغییر کرد", text: `شب‌های چهارشنبه و پنجشنبه: ${toman(price)}` });
      } catch (error) {
        showToast({ tone: "error", title: "نرخ ذخیره نشد", text: error instanceof ApiError ? (error.fields.weekend_price?.[0] ?? error.message) : messageOf(error) });
      }
    },
    [api, asHost, load, showToast],
  );

  // --- Failure scenarios (simulator only) ----------------------------------------

  const [runningScenario, setRunningScenario] = useState<ScenarioName | null>(null);

  const runScenario = useCallback(
    async (name: ScenarioName) => {
      if (!simulator || !calendar || !property || !today) return;
      setRunningScenario(name);

      const selected = range.checkIn && range.checkOut ? { checkIn: range.checkIn, checkOut: range.checkOut } : nearestAlternative(calendar, addDays(today, 7), 2);
      if (!selected) {
        setRunningScenario(null);
        return;
      }
      const { checkIn, checkOut } = selected;
      const stay = { check_in: checkIn, check_out: checkOut, ...guests, voucher: null };
      const priced = calculateQuote(property, checkIn, checkOut, totalGuests, null, (night) => calendar.get(night) ?? { price: property.base_price, kind: "base" });
      const guest = form.name.trim().length >= 3 && /^09\d{9}$/.test(latinDigits(form.phone.trim())) ? form : SAMPLE_GUEST;
      const request = { ...stay, guest_name: guest.name, guest_phone: guest.phone, expected_total: priced.grand_total };
      if (!range.checkOut) setRange(selected);

      try {
        switch (name) {
          case "race":
            simulator.scenarios.anotherGuestBooks(checkIn, checkOut);
            await reserve(request);
            break;
          case "price":
            simulator.scenarios.hostRaisesPrice(checkIn);
            await reserve(request);
            break;
          case "lost":
            simulator.scenarios.loseNextReply();
            if (guest === SAMPLE_GUEST) setForm(SAMPLE_GUEST);
            if ((await reserve(request)).ok)
              showToast({ tone: "success", title: "پاسخ اول گم شد، ولی فقط یک رزرو ثبت شد", text: "درخواست با همان Idempotency-Key تکرار شد و سرور همان رزرو را برگرداند." });
            break;
          case "validation":
            await api.calculatePrice({ property_code: PROPERTY_CODE, ...stay, check_in: checkOut, check_out: checkIn });
            break;
          case "csrf":
            simulator.scenarios.expireCsrfToken();
            await api.calculatePrice({ property_code: PROPERTY_CODE, ...stay });
            showToast({ tone: "success", title: "نشست بی‌صدا تازه شد", text: "پاسخ 419 گرفتیم، توکن تازه شد و درخواست تکرار شد. تاریخ و فرم شما دست نخورد." });
            break;
          case "session":
            simulator.scenarios.expireHostSession();
            await asHost(() => api.updateWeekendPrice(PROPERTY_CODE, property.weekend_price));
            showToast({ tone: "success", title: "ورود انجام شد و درخواست ادامه پیدا کرد", text: "لازم نبود کاری را از اول انجام دهید." });
            break;
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 422) {
          const message = Object.values(error.fields)[0]?.[0] ?? error.message;
          setNotice(message);
          showToast({ tone: "error", title: message, text: "سرور تاریخ برعکس را رد کرد (422). انتخاب قبلی شما سر جایش است." });
        } else showToast({ tone: "error", title: "درخواست کامل نشد", text: messageOf(error) });
      } finally {
        setRunningScenario(null);
      }
    },
    [api, asHost, calendar, form, guests, property, range, reserve, showToast, simulator, today, totalGuests],
  );

  return {
    log, clearLog: () => setLog([]),
    property, calendar, today, loadError, retryLoad: () => load().catch(() => setLoadError(true)),
    range, pickDay, clearRange, notice, flashed,
    guests, setGuests, voucher, applyVoucher, removeVoucher: () => setVoucher(null),
    form, setForm,
    quote, quoteIsConfirmed, quoteError: quoteError?.key === quoteKey ? quoteError.message : null,
    booking, checkoutOpen, openCheckout: () => {
      setBooking(null);
      setCheckoutOpen(true);
    },
    resumeCheckout: () => setCheckoutOpen(true), closeCheckout, submitCheckout, pay, expireBooking,
    hostMode, toggleHostMode, updateNight, updateWeekendPrice, loginOpen, login, cancelLogin,
    toasts, dismissToast, showToast,
    hasSimulator: simulator !== null, runScenario, runningScenario,
  };
}

export type BookingState = ReturnType<typeof useBooking>;
