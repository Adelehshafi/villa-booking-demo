"use client";

import {
  Bath, BedDouble, Cigarette, CircleCheck, CircleX, CookingPot, DoorOpen, Flame, Gamepad2, Heart, IdCard,
  Info, KeyRound, LogOut, MapPin, PartyPopper, PawPrint, Share2, ShieldCheck, Star, TriangleAlert, Users, Waves, X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { Transport } from "@/lib/api/client";
import type { Simulator } from "@/lib/api/simulator";
import { amenities, cancellation, REPO_URL, rules, villa, VILLA_CODE } from "@/lib/content";
import { switchLang, T } from "@/lib/lang";
import { useBooking, type BookingState, type Toast } from "@/lib/use-booking";
import { ApiConsole } from "./api-console";
import { BookingCard, MobileBar } from "./booking-card";
import { BookingCalendar } from "./calendar";
import { Checkout } from "./checkout";
import { Gallery } from "./gallery";
import { HostPanel, LoginModal } from "./host-panel";

const AMENITY_ICONS = { pool: Waves, game: Gamepad2, kitchen: CookingPot, comfort: ShieldCheck };
const RULE_ICONS = { in: DoorOpen, out: LogOut, party: PartyPopper, pet: PawPrint, smoke: Cigarette, id: IdCard };

const specs = () => [
  { icon: Users, title: T("6 guests", "۶ نفر"), text: T("Up to 4 extra", "تا ۴ نفر اضافه") },
  { icon: BedDouble, title: T("3 bedrooms", "۳ خواب مستر"), text: T("All en suite: 3 double beds and 4 floor beds", "۳ تخت دابل، ۴ دست رختخواب") },
  { icon: Bath, title: T("3 bathrooms", "۳ حمام"), text: T("One for each bedroom", "و سرویس بهداشتی") },
  { icon: Flame, title: T("Heated pool", "استخر آبگرم"), text: T("Outdoor, open all year", "روباز و چهارفصل") },
];

export function VillaPage({ transport, simulator }: { transport: Transport; simulator: Simulator | null }) {
  const state = useBooking(transport, simulator);
  const [consoleOpen, setConsoleOpen] = useState(false);

  return (
    <div className={consoleOpen ? "pb-(--console-height)" : "max-lg:pb-24"}>
      <Header state={state} />
      <main className="mx-auto max-w-7xl px-4 pt-5 sm:px-6">
        <TitleBlock state={state} />
        <Gallery />
        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_23.5rem]">
          <div className="grid min-w-0 gap-8">
            <Specs />
            <section aria-labelledby="about-title">
              <h2 id="about-title" className="mb-2 text-lg font-bold">
                {T("About the villa", "دربارهٔ ویلا")}
              </h2>
              <p className="max-w-[65ch] text-[0.9375rem] leading-8">{villa().description}</p>
            </section>
            <BookingCalendar state={state} />
            <div className="lg:hidden">{state.hostMode ? <HostPanel state={state} /> : <BookingCard state={state} />}</div>
            <Amenities />
            <Rules />
            <Cancellation />
          </div>
          <div className="sticky top-20 max-lg:hidden">{state.hostMode ? <HostPanel state={state} /> : <BookingCard state={state} />}</div>
        </div>
      </main>
      <Footer state={state} />
      {!state.hostMode && !consoleOpen && <MobileBar state={state} />}
      <ApiConsole state={state} open={consoleOpen} onToggle={() => setConsoleOpen(!consoleOpen)} />
      <Checkout state={state} />
      <LoginModal state={state} />
      <Toasts state={state} />
    </div>
  );
}

function Header({ state }: { state: BookingState }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <p className="flex items-center gap-2 text-lg font-extrabold">
          <KeyRound className="size-6 text-pine" aria-hidden /> {T("Denjsara", "دنج‌سرا")}
          <span className="rounded-md bg-copper-soft px-2 py-0.5 text-xs font-semibold text-copper">{T("Demo", "نمونه")}</span>
        </p>
        <div className="flex items-center sm:gap-2">
          <button type="button" onClick={switchLang} lang={T("fa", "en")} className="min-h-11 rounded-xl px-2 text-sm font-semibold hover:bg-canvas sm:px-3">
            {T("فارسی", "English")}
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={state.hostMode}
            onClick={state.toggleHostMode}
            className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold hover:bg-canvas min-[375px]:whitespace-nowrap sm:gap-2.5 sm:px-3"
          >
            {T("Host mode", "حالت میزبان")}
            <span className={`flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${state.hostMode ? "bg-pine" : "bg-muted/50"}`} aria-hidden>
              <span className={`size-5 rounded-full bg-white shadow transition-transform ${state.hostMode ? "ltr:translate-x-5 rtl:-translate-x-5" : ""}`} />
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}

function TitleBlock({ state }: { state: BookingState }) {
  const [saved, setSaved] = useState(false);

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) await navigator.share({ title: villa().title, url });
      else {
        await navigator.clipboard.writeText(url);
        state.showToast({ tone: "success", title: T("Page link copied", "لینک صفحه کپی شد") });
      }
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      if (!(error instanceof DOMException && error.name === "AbortError")) state.showToast({ tone: "error", title: T("Couldn’t copy the link", "کپی نشد"), text: T("Please copy it from the address bar.", "لینک را از نوار آدرس بردارید.") });
    }
  }

  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <MapPin className="size-4" aria-hidden /> {villa().location}
        </p>
        <h1 className="text-2xl font-extrabold leading-snug sm:text-3xl">{villa().title}</h1>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="flex items-center gap-1">
            <Star className="size-4 fill-copper text-copper" aria-hidden />
            <strong>{villa().rating}</strong> <span className="text-muted">{T(`from ${villa().reviews} reviews (sample)`, `از ${villa().reviews} نظر (نمونه)`)}</span>
          </span>
          <span className="flex items-center gap-1 font-semibold text-pine">
            <ShieldCheck className="size-4" aria-hidden /> {T("Top host", "میزبان برتر")}
          </span>
          <span className="text-muted">
            {T("Property code:", "کد ملک:")} <bdi>{VILLA_CODE}</bdi>
          </span>
        </p>
      </div>
      <div className="flex gap-1">
        <button type="button" onClick={share} className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-pine-soft">
          <Share2 className="size-4" aria-hidden /> {T("Share", "اشتراک")}
        </button>
        <button type="button" aria-pressed={saved} onClick={() => setSaved(!saved)} className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-pine-soft">
          <Heart className={`size-4 ${saved ? "fill-danger text-danger" : ""}`} aria-hidden /> {saved ? T("Saved", "ذخیره شد") : T("Save", "ذخیره")}
        </button>
      </div>
    </div>
  );
}

function Specs() {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-5 border-b border-line pb-8 sm:grid-cols-4">
      {specs().map(({ icon: Icon, title, text }) => (
        <li key={title}>
          <Icon className="mb-1 size-6 text-pine" aria-hidden />
          <p className="font-bold">{title}</p>
          <p className="text-sm leading-6 text-muted">{text}</p>
        </li>
      ))}
    </ul>
  );
}

function Amenities() {
  return (
    <section aria-labelledby="amenities-title">
      <h2 id="amenities-title" className="mb-3 text-lg font-bold">
        {T("Amenities", "امکانات")}
      </h2>
      <div className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {amenities().map(({ icon, title, items }, index) => {
          const Icon = AMENITY_ICONS[icon];
          return (
            <details key={title} open={index === 0} className="group px-4 sm:px-5">
              <summary className="flex min-h-14 list-none items-center gap-3 font-semibold">
                <Icon className="size-5 text-pine" aria-hidden /> {title}
                <span className="ms-auto text-xl font-light text-muted transition-transform group-open:rotate-45" aria-hidden>
                  +
                </span>
              </summary>
              <ul className="grid gap-2 pb-4 text-sm sm:grid-cols-2">
                {items.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CircleCheck className="mt-1 size-4 shrink-0 text-pine" aria-hidden /> {item}
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </div>
    </section>
  );
}

function Rules() {
  return (
    <section aria-labelledby="rules-title">
      <h2 id="rules-title" className="mb-3 text-lg font-bold">
        {T("House rules and check-in times", "قوانین و ساعت تحویل")}
      </h2>
      <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {rules().map(({ icon, title, text }) => {
          const Icon = RULE_ICONS[icon];
          return (
            <li key={title} className="flex gap-3">
              <Icon className="mt-1 size-5 shrink-0 text-pine" aria-hidden />
              <p className="text-sm">
                <strong className="block">{title}</strong>
                <span className="text-muted">{text}</span>
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Cancellation() {
  return (
    <section aria-labelledby="cancel-title">
      <h2 id="cancel-title" className="mb-3 text-lg font-bold">
        {T("Cancellation policies", "قوانین لغو رزرو")}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-3">
        {cancellation().map((policy) => {
          const current = "current" in policy;
          return (
            <li key={policy.id} className={`rounded-xl border p-4 text-sm ${current ? "border-pine bg-pine-soft" : "border-line"}`}>
              <p className="font-bold">{policy.title}</p>
              {current && <p className="text-xs font-semibold text-pine">{T("This villa’s policy", "قانون همین ویلا")}</p>}
              <p className="mt-1 leading-7 text-muted">{policy.text}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Footer({ state }: { state: BookingState }) {
  return (
    <footer className="mt-14 border-t border-line bg-surface">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-muted sm:px-6">
        <p className="max-w-[70ch]">
          {T("This page is a technical demo. The villa, host, rating, and prices are made up, and no real booking or payment takes place. Photos are from Pixabay.", "این صفحه نمونهٔ فنی است. ویلا، میزبان، امتیاز و قیمت‌ها ساختگی‌اند و رزرو یا پرداخت واقعی انجام نمی‌شود. عکس‌ها از Pixabay هستند.")}
          {state.hasSimulator && T(" The server is simulated on this page. The real Laravel code is on GitHub.", " سرور در این صفحه شبیه‌سازی شده و کد واقعی Laravel در گیت‌هاب است.")}
        </p>
        <a href={REPO_URL} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold text-pine hover:underline">
          {T("Laravel and Next.js code on GitHub", "کد Laravel و Next.js در گیت‌هاب")}
        </a>
      </div>
    </footer>
  );
}

const TOAST_STYLE = {
  info: { icon: Info, color: "text-pine" },
  success: { icon: CircleCheck, color: "text-pine" },
  warning: { icon: TriangleAlert, color: "text-copper" },
  error: { icon: CircleX, color: "text-danger" },
};

function Toasts({ state }: { state: BookingState }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-3 top-20 z-50 mx-auto grid max-w-md gap-2">
      {state.toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onClose={state.dismissToast} />
      ))}
    </div>
  );
}

function ToastItem({ toast, onClose }: { toast: Toast; onClose: (id: number) => void }) {
  const [paused, setPaused] = useState(false);
  const { icon: Icon, color } = TOAST_STYLE[toast.tone];

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => onClose(toast.id), toast.action ? 14_000 : 7_000);
    return () => clearTimeout(timer);
  }, [paused, toast, onClose]);

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pointer-events-auto flex animate-toast items-start gap-3 rounded-xl border border-line bg-surface p-3 ps-4 shadow-lift"
    >
      <Icon className={`mt-1 size-5 shrink-0 ${color}`} aria-hidden />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-bold">{toast.title}</p>
        {toast.text && <p className="leading-6 text-muted">{toast.text}</p>}
        {toast.action && (
          <button
            type="button"
            className="min-h-11 font-bold text-pine underline underline-offset-4"
            onClick={() => {
              toast.action?.run();
              onClose(toast.id);
            }}
          >
            {toast.action.label}
          </button>
        )}
      </div>
      <button type="button" onClick={() => onClose(toast.id)} aria-label={T("Dismiss message", "بستن پیام")} className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-canvas">
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
