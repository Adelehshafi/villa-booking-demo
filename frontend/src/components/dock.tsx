"use client";

import type { Ref } from "react";
import { counted, money, num } from "@/lib/format";
import { getKit } from "@/lib/kit";
import { T } from "@/lib/lang";
import type { BookingState } from "@/lib/use-booking";
import { actionText } from "./booking-card";
import { Button } from "./ui";

/** One solid bar for the Inspector and, on small screens, the price. Nothing floats over the page. */
export function Dock({ state, onInspect, opener }: { state: BookingState; onInspect: () => void; opener: Ref<HTMLButtonElement> }) {
  const { quote, range, quoteIsConfirmed, hostMode } = state;
  const ready = Boolean(range.checkIn && range.checkOut && quote);
  const name = T("System & Security Inspector", "بازرس سیستم و امنیت");

  return (
    <div role="region" aria-label={T("Booking and demo tools", "رزرو و ابزارهای دمو")} className="screen-only fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-2 sm:px-6 max-lg:py-2">
        <button ref={opener} id="inspector-button" type="button" onClick={onInspect} aria-label={name} className="flex min-h-12 min-w-12 items-center justify-center gap-2.5 rounded-xl px-2 text-sm font-bold hover:bg-pine-soft">
          <span aria-hidden dir="ltr" className="font-mono text-pine">&gt;_</span>
          <span className={hostMode ? "" : "max-lg:hidden"}>{name}</span>
        </button>
        <button type="button" onClick={() => getKit().openPalette()} className="flex min-h-12 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-pine-soft hover:text-ink max-lg:hidden">
          {T("Commands", "فرمان‌ها")} <kbd dir="ltr" className="rounded border border-line px-1.5 font-mono text-xs">Ctrl K</kbd>
        </button>
        <p className="ms-auto text-xs text-muted max-lg:hidden">{T("Runs in your browser. No booking or payment system is connected.", "همه‌چیز در مرورگر شما اجرا می‌شود و به سامانهٔ رزرو یا پرداخت وصل نیست.")}</p>
        {!hostMode && (
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2 lg:hidden">
            <p className="min-w-0 text-sm leading-5">
              <strong className="block text-base">{ready && quote ? money(quote.grand_total) : state.property ? money(state.property.base_price) : "…"}</strong>
              <span className="block text-xs text-muted">
                {ready && quote ? T(`${counted(quote.nights_count, "night", "شب")}, deposit included`, `${num(quote.nights_count)} شب، با ودیعه`) : T("From, per night", "شروع قیمت هر شب")}
              </span>
            </p>
            <Button className="shrink-0" disabled={ready && !quoteIsConfirmed} onClick={ready ? state.openCheckout : () => document.getElementById("calendar")?.scrollIntoView({ block: "center" })}>
              {ready ? actionText(state) : T("Select dates", "انتخاب تاریخ")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
