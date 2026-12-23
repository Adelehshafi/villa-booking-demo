"use client";

import { Baby, BadgePercent, CalendarDays, Check, ChevronDown, LoaderCircle, Minus, Plus, User, X } from "lucide-react";
import { useId, useState } from "react";
import { counted, dateText, latinDigits, money, num, rangeText } from "@/lib/format";
import { T } from "@/lib/lang";
import type { Quote } from "@/lib/types";
import type { BookingState } from "@/lib/use-booking";
import { Button, inputClass } from "./ui";

export function BookingCard({ state }: { state: BookingState }) {
  const { property, range, quote, quoteIsConfirmed, quoteError } = state;
  const ready = Boolean(range.checkIn && range.checkOut);
  const toCalendar = () => document.getElementById("calendar")?.scrollIntoView({ block: "center" });

  return (
    <aside aria-label={T("Booking summary", "خلاصهٔ رزرو")} className="rounded-2xl border border-line bg-surface p-5 shadow-lift">
      {state.booking?.status === "held" && !state.checkoutOpen && (
        <div className="mb-4 rounded-xl bg-pine-soft p-3 text-sm">
          <p>
            {T(`${rangeText(state.booking.check_in, state.booking.check_out)} is on hold for you.`, `${rangeText(state.booking.check_in, state.booking.check_out)} برای شما نگه داشته شده است.`)}
          </p>
          <Button className="mt-2 w-full" onClick={state.resumeCheckout}>
            {T("Continue to test payment", "ادامهٔ پرداخت آزمایشی")}
          </Button>
        </div>
      )}
      <p className="mb-4 text-sm text-muted">
        {T("From", "شروع قیمت از")} <strong className="text-xl font-extrabold text-ink">{property ? T(money(property.base_price), num(property.base_price)) : "…"}</strong> {T("per night", "تومان برای هر شب")}
      </p>

      <button type="button" onClick={toCalendar} className="grid w-full grid-cols-2 divide-x divide-line rtl:divide-x-reverse overflow-hidden rounded-xl border border-line text-start transition-colors hover:border-pine">
        {(["checkIn", "checkOut"] as const).map((key) => (
          <span key={key} className="px-3 py-2">
            <span className="flex items-center gap-1 text-xs text-muted">
              <CalendarDays className="size-3.5" aria-hidden /> {key === "checkIn" ? T("Check-in", "ورود") : T("Check-out", "خروج")}
            </span>
            <span className="block text-sm font-semibold">{range[key] ? dateText(range[key], true) : T("Select dates", "انتخاب تاریخ")}</span>
          </span>
        ))}
      </button>

      <GuestPicker state={state} />

      {ready && quote && (
        <>
          <VoucherField state={state} />
          <PriceBreakdown quote={quote} pendingVoucher={!quoteIsConfirmed && state.voucher !== null} />
        </>
      )}
      {quoteError && (
        <p role="alert" className="mt-3 rounded-xl bg-danger-soft p-3 text-sm text-danger">
          {quoteError}
        </p>
      )}

      <Button className="mt-4 min-h-12 w-full text-base" onClick={ready ? state.openCheckout : toCalendar} disabled={ready && !quoteIsConfirmed}>
        {ready && !quoteIsConfirmed && !quoteError && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
        {!ready ? T("Select dates", "انتخاب تاریخ") : quoteIsConfirmed ? T("Continue booking", "ادامهٔ رزرو") : quoteError ? T("Price not confirmed", "قیمت تأیید نشد") : T("Confirming price…", "تأیید قیمت با سرور…")}
      </Button>
      <p className="mt-2 text-center text-xs text-muted">{T("You won’t be charged yet.", "در این مرحله مبلغی پرداخت نمی‌کنید.")}</p>
    </aside>
  );
}

function GuestPicker({ state }: { state: BookingState }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const { guests, setGuests, property } = state;
  const base = property?.base_capacity ?? 6;
  const max = base + (property?.max_extra_guests ?? 4);
  const total = guests.adults + guests.children;
  const extra = Math.max(0, total - base);

  const rows = [
    { key: "adults", label: T("Adults", "بزرگسال"), note: T("Ages 12 and up", "۱۲ سال به بالا"), icon: User, min: 1 },
    { key: "children", label: T("Children", "کودک"), note: T("Under 12", "زیر ۱۲ سال"), icon: Baby, min: 0 },
  ] as const;

  return (
    <div className="mt-3 rounded-xl border border-line">
      <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)} className="flex min-h-12 w-full items-center justify-between rounded-xl px-3 text-sm font-semibold hover:text-pine">
        <span>
          {counted(total, "guest", "نفر")}
          {extra > 0 && <span className="font-normal text-copper">{T(` (${num(extra)} extra)`, ` (شامل ${num(extra)} نفر اضافه)`)}</span>}
        </span>
        <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      <div id={panel} hidden={!open} className="border-t border-line p-3">
        {rows.map(({ key, label, note, icon: Icon, min }) => (
          <div key={key} className="flex items-center justify-between py-1.5">
            <span className="flex items-center gap-2 text-sm">
              <Icon className="size-4 text-muted" aria-hidden />
              <span>
                {label} <span className="block text-xs text-muted">{note}</span>
              </span>
            </span>
            <span className="flex items-center gap-1">
              <StepButton label={T(`Fewer ${label.toLowerCase()}`, `کم کردن ${label}`)} disabled={guests[key] <= min} onClick={() => setGuests({ ...guests, [key]: guests[key] - 1 })}>
                <Minus className="size-4" aria-hidden />
              </StepButton>
              <span className="w-7 text-center font-bold" aria-live="polite">
                {num(guests[key])}
              </span>
              <StepButton label={T(`More ${label.toLowerCase()}`, `اضافه کردن ${label}`)} disabled={total >= max} onClick={() => setGuests({ ...guests, [key]: guests[key] + 1 })}>
                <Plus className="size-4" aria-hidden />
              </StepButton>
            </span>
          </div>
        ))}
        <p className="mt-2 rounded-lg bg-canvas p-2.5 text-xs text-muted">
          {total >= max
            ? T(`This villa sleeps up to ${num(max)} guests.`, `ظرفیت ویلا حداکثر ${num(max)} نفر است.`)
            : T(
                `Up to ${num(base)} guests at no extra charge. Each additional guest is ${property ? money(property.extra_guest_fee) : "…"} per night.`,
                `تا ${num(base)} نفر بدون هزینهٔ اضافه؛ از نفر ${num(base + 1)}‌ام هر شب ${property ? money(property.extra_guest_fee) : "…"} به ازای هر نفر.`,
              )}
        </p>
      </div>
    </div>
  );
}

function StepButton({ label, ...props }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-label={label} className="grid size-11 place-items-center rounded-full border border-line hover:border-pine hover:text-pine disabled:cursor-not-allowed disabled:opacity-35" {...props} />;
}

function VoucherField({ state }: { state: BookingState }) {
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (state.voucher) {
    return (
      <p className="mt-3 flex min-h-11 items-center justify-between rounded-xl bg-pine-soft ps-3 text-sm text-pine">
        <span className="flex items-center gap-2 font-semibold">
          <Check className="size-4" aria-hidden /> {T("Code", "کد")} <bdi>{state.voucher}</bdi> {T("applied", "اعمال شد")}
        </span>
        <button type="button" onClick={state.removeVoucher} aria-label={T("Remove discount code", "حذف کد تخفیف")} className="grid size-11 place-items-center rounded-xl hover:bg-surface">
          <X className="size-4" aria-hidden />
        </button>
      </p>
    );
  }

  return (
    <form
      className="mt-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!code.trim()) return setError(T("Enter a discount code.", "کد تخفیف را وارد کنید."));
        setBusy(true);
        setError(await state.applyVoucher(latinDigits(code)));
        setBusy(false);
      }}
    >
      <label htmlFor={id} className="sr-only">
        {T("Discount code", "کد تخفیف")}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          dir="ltr"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder={T("Discount code", "کد تخفیف")}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-note`}
          className={`${inputClass} min-w-0 flex-1 text-center uppercase`}
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setError(null);
          }}
        />
        <Button type="submit" variant="outline" className="min-h-12" disabled={busy}>
          {busy ? "…" : T("Apply", "اعمال")}
        </Button>
      </div>
      <p id={`${id}-note`} role={error ? "alert" : undefined} className={`mt-1 flex items-center gap-1 text-xs ${error ? "text-danger" : "text-muted"}`}>
        {error ?? (
          <>
            <BadgePercent className="size-3.5" aria-hidden /> {T("Sample code:", "کد نمونه:")}
            <button type="button" className="min-h-6 font-bold text-pine underline underline-offset-4" onClick={() => setCode("VILLA1405")}>
              VILLA1405
            </button>
          </>
        )}
      </p>
    </form>
  );
}

export function PriceBreakdown({ quote, pendingVoucher = false }: { quote: Quote; pendingVoucher?: boolean }) {
  const lines: [string, number][] = [];
  if (quote.regular.count) lines.push([counted(quote.regular.count, "standard night", "شب عادی"), quote.regular.amount]);
  if (quote.peak.count) lines.push([counted(quote.peak.count, "weekend or holiday night", "شب آخر هفته یا تعطیل"), quote.peak.amount]);
  if (quote.extra_guests) lines.push([`${counted(quote.extra_guests, "extra guest", "نفر اضافه")} × ${counted(quote.nights_count, "night", "شب")}`, quote.extra_guests_fee]);
  lines.push([T("Cleaning fee", "نظافت"), quote.cleaning_fee]);

  return (
    <div className="mt-4 text-sm">
      <dl className="grid gap-1.5">
        {lines.map(([label, amount]) => (
          <Line key={label} label={label} value={money(amount)} />
        ))}
        {quote.discount > 0 && <Line label={`${T("Discount", "تخفیف")} ${quote.voucher ?? ""}`} value={T(`−${money(quote.discount)}`, `${num(quote.discount)}− تومان`)} className="font-semibold text-pine" />}
        {pendingVoucher && <Line label={T("Discount", "تخفیف")} value={T("Calculating…", "در حال محاسبه…")} className="text-muted" />}
        <Line label={T("Damage deposit (refundable)", "ودیعهٔ خسارت (برمی‌گردد)")} value={money(quote.damage_deposit)} className="border-t border-dashed border-line pt-1.5" />
        <Line label={T("Total", "مبلغ کل")} value={money(quote.grand_total)} className="border-t border-line pt-2 text-base font-extrabold" />
      </dl>
      <dl className="mt-3 grid gap-1 rounded-xl bg-canvas p-3">
        <Line label={T("50% prepayment, due now", "پیش‌پرداخت ۵۰٪، همین حالا")} value={money(quote.pay_now)} className="font-bold text-pine" />
        <Line label={T("Balance and deposit, due at check-in", "باقی‌مانده و ودیعه، هنگام تحویل")} value={money(quote.pay_at_check_in)} />
      </dl>
    </div>
  );
}

function Line({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${className}`}>
      <dt>{label}</dt>
      <dd className="whitespace-nowrap">{value}</dd>
    </div>
  );
}

export function MobileBar({ state }: { state: BookingState }) {
  const { quote, range, quoteIsConfirmed } = state;
  const ready = Boolean(range.checkIn && range.checkOut && quote);
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-line bg-surface/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden">
      <p className="min-w-0 text-sm leading-6">
        {ready && quote ? (
          <>
            <strong className="block text-base">{money(quote.grand_total)}</strong>
            <span className="text-xs text-muted">{T(`${counted(quote.nights_count, "night", "شب")}, deposit included`, `${num(quote.nights_count)} شب، با ودیعه`)}</span>
          </>
        ) : (
          <>
            <strong className="block text-base">{state.property ? money(state.property.base_price) : "…"}</strong>
            <span className="text-xs text-muted">{T("Starting price per night", "شروع قیمت هر شب")}</span>
          </>
        )}
      </p>
      <Button className="shrink-0 px-6" disabled={ready && !quoteIsConfirmed} onClick={ready ? state.openCheckout : () => document.getElementById("calendar")?.scrollIntoView({ block: "center" })}>
        {ready ? (quoteIsConfirmed ? T("Continue booking", "ادامهٔ رزرو") : T("Confirming…", "تأیید قیمت…")) : T("Select dates", "انتخاب تاریخ")}
      </Button>
    </div>
  );
}
