"use client";

import { Lock, LockOpen, RotateCcw, Save, X } from "lucide-react";
import { useId, useState } from "react";
import { fa, jalaliText, latinDigits, toman } from "@/lib/format";
import type { CalendarNight } from "@/lib/types";
import type { BookingState } from "@/lib/use-booking";
import { Button, Field, inputClass, Modal } from "./ui";

const parsePrice = (text: string): number | null => {
  const digits = latinDigits(text).replace(/[^\d]/g, "");
  return digits ? Number(digits) : null;
};

function PriceInput({ id, value, onChange, error }: { id: string; value: number | null; onChange: (value: number | null) => void; error?: boolean }) {
  return (
    <input
      id={id}
      inputMode="numeric"
      dir="ltr"
      autoComplete="off"
      aria-invalid={error}
      aria-describedby={`${id}-note`}
      className={`${inputClass} text-start`}
      value={value === null ? "" : fa(value)}
      onChange={(event) => onChange(parsePrice(event.target.value))}
    />
  );
}

const priceError = (value: number | null): string | undefined =>
  value === null || value < 100_000 || value > 1_000_000_000 ? "بین ۱۰۰ هزار تا ۱ میلیارد تومان وارد کنید." : undefined;

export function NightEditor({ state, night, onClose }: { state: BookingState; night: CalendarNight; onClose: () => void }) {
  const id = useId();
  const [price, setPrice] = useState<number | null>(night.price);
  const booked = night.status === "booked";
  const blocked = night.status === "blocked";

  return (
    <div className="mt-5 animate-rise rounded-xl border border-line bg-canvas p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-bold">{jalaliText(night.date, true)}</h3>
        <button type="button" onClick={onClose} aria-label="بستن ویرایش شب" className="grid size-11 place-items-center rounded-full text-muted hover:bg-surface">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      {booked ? (
        <p className="text-sm text-muted">این شب رزرو مهمان دارد. برای همین نه بسته می‌شود و نه قیمتش عوض می‌شود.</p>
      ) : (
        <div className="grid items-start gap-3 sm:grid-cols-[1fr_auto_auto]">
          <Field id={id} label="قیمت این شب (تومان)" error={priceError(price)} hint={price ? toman(price) : undefined}>
            <PriceInput id={id} value={price} onChange={setPrice} error={Boolean(priceError(price))} />
          </Field>
          <Button className="sm:mt-8" disabled={Boolean(priceError(price)) || price === night.price} onClick={() => state.updateNight(night.date, { price })}>
            <Save className="size-4" aria-hidden /> ذخیرهٔ قیمت
          </Button>
          <Button className="sm:mt-8" variant="outline" onClick={() => state.updateNight(night.date, { blocked: !blocked })}>
            {blocked ? <LockOpen className="size-4" aria-hidden /> : <Lock className="size-4" aria-hidden />}
            {blocked ? "باز کردن شب" : "بستن شب"}
          </Button>
          {night.kind === "custom" && (
            <Button variant="ghost" className="sm:col-span-3 sm:justify-self-start" onClick={() => { state.updateNight(night.date, { price: null }); onClose(); }}>
              <RotateCcw className="size-4" aria-hidden /> برگشت به نرخ عادی
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function HostPanel({ state }: { state: BookingState }) {
  const weekendPrice = state.property?.weekend_price ?? null;
  return (
    <aside className="rounded-2xl border border-line bg-surface p-5 shadow-lift">
      <p className="text-xs font-bold text-copper">حالت میزبان</p>
      <h2 className="text-lg font-bold">نرخ و تقویم ویلا</h2>
      <p className="mb-4 mt-1 text-sm text-muted">هر تغییر همان لحظه در تقویم و قیمت مهمان دیده می‌شود. شبی که رزرو دارد قابل بستن نیست.</p>
      {/* A new key resets the draft when the saved price changes. */}
      <WeekendForm key={weekendPrice} saved={weekendPrice} onSave={state.updateWeekendPrice} />
      <Button variant="outline" className="mt-3 w-full" onClick={state.toggleHostMode}>
        دیدن نتیجه در حالت مهمان
      </Button>
    </aside>
  );
}

function WeekendForm({ saved, onSave }: { saved: number | null; onSave: (price: number) => Promise<void> }) {
  const id = useId();
  const [price, setPrice] = useState(saved);
  const [saving, setSaving] = useState(false);
  const error = priceError(price);

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (error || price === null) return;
        setSaving(true);
        await onSave(price);
        setSaving(false);
      }}
    >
      <Field id={id} label="نرخ شب‌های چهارشنبه و پنجشنبه (تومان)" error={error} hint={price ? toman(price) : undefined}>
        <PriceInput id={id} value={price} onChange={setPrice} error={Boolean(error)} />
      </Field>
      <Button type="submit" className="mt-3 w-full" disabled={Boolean(error) || price === saved || saving}>
        <Save className="size-4" aria-hidden /> {saving ? "در حال ذخیره…" : "ذخیرهٔ نرخ آخر هفته"}
      </Button>
    </form>
  );
}

export function LoginModal({ state }: { state: BookingState }) {
  return (
    <Modal open={state.loginOpen} onClose={state.cancelLogin} title="نشست شما تمام شده است">
      <LoginForm state={state} />
    </Modal>
  );
}

function LoginForm({ state }: { state: BookingState }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (mail: string, secret: string) => {
    setBusy(true);
    setError(await state.login(mail, secret));
    setBusy(false);
  };

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (state.hasSimulator) void submit("host@example.com", "demo");
        else void submit(email, password);
      }}
    >
      <p className="text-sm text-muted">دوباره وارد شوید؛ درخواست قبلی از همان‌جا ادامه پیدا می‌کند و چیزی که پر کرده‌اید پاک نمی‌شود.</p>
      {state.hasSimulator ? (
        <p className="rounded-xl bg-pine-soft p-3 text-sm">این یک نمایش است و رمز لازم ندارد.</p>
      ) : (
        <>
          <Field id={`${id}-mail`} label="ایمیل میزبان">
            <input id={`${id}-mail`} type="email" autoComplete="username" required dir="ltr" className={inputClass} value={email} onChange={(event) => setEmail(event.target.value)} />
          </Field>
          <Field id={`${id}-pass`} label="رمز عبور">
            <input id={`${id}-pass`} type="password" autoComplete="current-password" required dir="ltr" className={inputClass} value={password} onChange={(event) => setPassword(event.target.value)} />
          </Field>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy ? "در حال ورود…" : state.hasSimulator ? "ورود دوباره به‌عنوان میزبان نمونه" : "ورود"}
      </Button>
    </form>
  );
}
