"use client";

import { Banknote, CircleCheck, CreditCard, LoaderCircle, Printer, Timer, TimerOff } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { VILLA } from "@/lib/content";
import { fa, faDigits, jalaliNumeric, jalaliText, latinDigits, toman } from "@/lib/format";
import type { Booking } from "@/lib/types";
import type { BookingState } from "@/lib/use-booking";
import { PriceBreakdown } from "./booking-card";
import { Button, Field, inputClass, Modal } from "./ui";

const GATEWAYS = [
  { id: "zarinpal", title: "زرین‌پال", note: "همهٔ کارت‌های عضو شتاب", icon: CreditCard },
  { id: "mellat", title: "به‌پرداخت ملت", note: "درگاه مستقیم بانکی", icon: CreditCard },
  { id: "card", title: "کارت‌به‌کارت شرکتی", note: "تأیید دستی توسط پشتیبانی", icon: Banknote },
] as const;

export function Checkout({ state }: { state: BookingState }) {
  const { booking, checkoutOpen } = state;
  const step = !booking ? 0 : booking.status === "confirmed" ? 2 : 1;
  const title = ["مشخصات مهمان", "پرداخت آزمایشی", "رسید رزرو"][step];

  return (
    <Modal open={checkoutOpen} onClose={state.closeCheckout} title={title}>
      <ol className="screen-only mb-5 grid grid-cols-3 gap-2 text-center text-xs" aria-label="مراحل رزرو">
        {["مشخصات", "پرداخت", "رسید"].map((name, i) => (
          <li key={name} aria-current={i === step ? "step" : undefined} className={`border-t-4 pt-1.5 ${i <= step ? "border-pine font-bold text-pine" : "border-line text-muted"}`}>
            {name}
          </li>
        ))}
      </ol>
      {!booking && <GuestStep state={state} />}
      {booking?.status === "held" && <PaymentStep state={state} booking={booking} />}
      {booking?.status === "expired" && <ExpiredStep state={state} />}
      {booking?.status === "confirmed" && <Receipt booking={booking} name={state.form.name} />}
    </Modal>
  );
}

function GuestStep({ state }: { state: BookingState }) {
  const id = useId();
  const { range, quote, form, setForm, quoteIsConfirmed } = state;
  const [errors, setErrors] = useState<{ name?: string; phone?: string; other?: string }>({});
  const [busy, setBusy] = useState(false);

  if (!range.checkIn || !range.checkOut || !quote) return <p className="text-sm text-muted">تاریخ اقامت دیگر انتخاب نیست. پنجره را ببندید و تاریخ را دوباره انتخاب کنید.</p>;

  async function submit() {
    const next = {
      name: form.name.trim().length < 3 ? "نام و نام خانوادگی را کامل وارد کنید." : undefined,
      phone: /^09\d{9}$/.test(latinDigits(form.phone.trim())) ? undefined : "شمارهٔ موبایل باید مثل ۰۹۱۲۳۴۵۶۷۸۹ باشد.",
    };
    setErrors(next);
    if (next.name || next.phone) {
      document.getElementById(next.name ? `${id}-name` : `${id}-phone`)?.focus();
      return;
    }
    setBusy(true);
    const result = await state.submitCheckout();
    setBusy(false);
    if (!result.ok) {
      const { guest_name, guest_phone, ...rest } = result.fields;
      setErrors({ name: guest_name?.[0], phone: guest_phone?.[0], other: Object.values(rest)[0]?.[0] });
    }
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <p className="rounded-xl bg-canvas p-3 text-sm">
        {VILLA.title}
        <span className="block font-semibold">
          {jalaliText(range.checkIn, true)} تا {jalaliText(range.checkOut, true)}، {fa(quote.nights_count)} شب، {fa(state.guests.adults + state.guests.children)} نفر
        </span>
      </p>
      <Field id={`${id}-name`} label="نام و نام خانوادگی" error={errors.name}>
        <input id={`${id}-name`} autoComplete="name" aria-invalid={Boolean(errors.name)} aria-describedby={`${id}-name-note`} className={inputClass} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
      </Field>
      <Field id={`${id}-phone`} label="شمارهٔ موبایل" error={errors.phone} hint="با رقم فارسی یا انگلیسی. چون نمونه است، شمارهٔ واقعی لازم نیست.">
        <input id={`${id}-phone`} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="۰۹۱۲۳۴۵۶۷۸۹" aria-invalid={Boolean(errors.phone)} aria-describedby={`${id}-phone-note`} className={`${inputClass}`} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
      </Field>
      <PriceBreakdown quote={quote} pendingVoucher={!quoteIsConfirmed && state.voucher !== null} />
      {errors.other && (
        <p role="alert" className="text-sm text-danger">
          {errors.other}
        </p>
      )}
      <Button type="submit" className="min-h-12 text-base" disabled={busy || !quoteIsConfirmed}>
        {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
        {busy ? "در حال نگه داشتن تاریخ…" : "نگه داشتن تاریخ برای ۱۵ دقیقه"}
      </Button>
    </form>
  );
}

/** Counts to the server's deadline, so a sleeping tab still shows the right time. */
function useSecondsLeft(deadline: string | null, onEnd: () => void): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!deadline) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((Date.parse(deadline) - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds === 0) {
        clearInterval(timer);
        onEnd();
      }
    };
    const timer = setInterval(tick, 1000);
    const first = setTimeout(tick, 0);
    return () => {
      clearInterval(timer);
      clearTimeout(first);
    };
  }, [deadline, onEnd]);
  return left;
}

function PaymentStep({ state, booking }: { state: BookingState; booking: Booking }) {
  const [gateway, setGateway] = useState<string>(GATEWAYS[0].id);
  const [busy, setBusy] = useState(false);
  const left = useSecondsLeft(booking.expires_at, state.expireBooking);
  const clock = left === null ? "۱۵:۰۰" : faDigits(`${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`);

  return (
    <div className="grid gap-4">
      <p className={`flex items-center justify-between rounded-xl p-3 text-sm ${left !== null && left < 120 ? "bg-danger-soft text-danger" : "bg-pine-soft text-pine"}`}>
        <span className="flex items-center gap-2">
          <Timer className="size-5" aria-hidden /> این تاریخ برای شما نگه داشته شد
        </span>
        <span role="timer" className="tabular text-xl font-extrabold" dir="ltr">
          {clock}
        </span>
      </p>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-semibold">روش پرداخت</legend>
        {GATEWAYS.map(({ id, title, note, icon: Icon }) => (
          <label key={id} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-2 has-checked:border-pine has-checked:bg-pine-soft has-focus-visible:outline-2 has-focus-visible:outline-pine">
            <input type="radio" name="gateway" value={id} checked={gateway === id} onChange={() => setGateway(id)} className="size-4 accent-pine" />
            <Icon className="size-5 text-muted" aria-hidden />
            <span className="text-sm font-semibold">
              {title}
              <span className="block text-xs font-normal text-muted">{note}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="rounded-xl bg-copper-soft p-3 text-sm text-copper">پرداخت آزمایشی است: به درگاهی وصل نمی‌شوید، اطلاعات کارت پرسیده نمی‌شود و پولی کم نمی‌شود.</p>
      <Button
        className="min-h-12 text-base"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await state.pay();
          setBusy(false);
        }}
      >
        {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
        پرداخت آزمایشی {toman(booking.quote.pay_now)}
      </Button>
    </div>
  );
}

function ExpiredStep({ state }: { state: BookingState }) {
  return (
    <div className="grid justify-items-center gap-3 py-6 text-center">
      <TimerOff className="size-10 text-copper" aria-hidden />
      <p className="font-bold">مهلت ۱۵ دقیقه تمام شد و تاریخ آزاد شد.</p>
      <p className="text-sm text-muted">مشخصات شما محفوظ است. می‌توانید همان تاریخ را، اگر هنوز خالی باشد، دوباره انتخاب کنید.</p>
      <Button onClick={state.closeCheckout}>انتخاب دوبارهٔ تاریخ</Button>
    </div>
  );
}

function Receipt({ booking, name }: { booking: Booking; name: string }) {
  const rows = [
    ["ویلا", `${VILLA.title} (${VILLA.code})`],
    ["به نام", name],
    ["ورود", `${jalaliText(booking.check_in, true)}، ${jalaliNumeric(booking.check_in)}، از ساعت ۱۴:۰۰`],
    ["خروج", `${jalaliText(booking.check_out, true)}، ${jalaliNumeric(booking.check_out)}، تا ساعت ۱۲:۰۰`],
    ["مهمانان", `${fa(booking.adults)} بزرگسال${booking.children ? ` و ${fa(booking.children)} کودک` : ""}`],
  ];
  return (
    <div className="print-area">
      <div className="mb-5 grid justify-items-center gap-1 text-center">
        <CircleCheck className="size-11 text-pine" aria-hidden />
        <p className="text-lg font-extrabold">رزرو ثبت شد</p>
        <p className="text-sm text-muted">کد رزرو</p>
        <p className="text-2xl font-extrabold tracking-wide" dir="ltr">
          {booking.code}
        </p>
      </div>
      <dl className="grid gap-2 rounded-xl border border-line p-4 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[4.5rem_1fr] gap-2">
            <dt className="text-muted">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <PriceBreakdown quote={booking.quote} />
      <p className="mt-4 text-center text-xs text-muted">رسید نمونه است و ارزش مالی یا حقوقی ندارد.</p>
      <Button className="screen-only mt-4 w-full" onClick={() => window.print()}>
        <Printer className="size-4" aria-hidden /> چاپ یا ذخیرهٔ PDF
      </Button>
    </div>
  );
}
