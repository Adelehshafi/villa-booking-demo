"use client";

import { Bug, ChevronDown, ExternalLink, LoaderCircle, Terminal, Trash2, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { Exchange } from "@/lib/api/client";
import { bugs, legacyNightsTotal } from "@/lib/bugs";
import { counted, money } from "@/lib/format";
import { T } from "@/lib/lang";
import type { BookingState, ScenarioName } from "@/lib/use-booking";

const scenarios = (): { name: ScenarioName; status: string; title: string; text: string }[] => [
  { name: "race", status: "409", title: T("Simultaneous booking conflict", "تداخل رزرو هم‌زمان"), text: T("Another guest books the same dates just before you.", "مهمان دیگری درست قبل از شما همین تاریخ را می‌گیرد.") },
  { name: "validation", status: "422", title: T("Invalid dates", "تاریخ نامعتبر"), text: T("The check-out date is sent before the check-in date.", "تاریخ خروج قبل از تاریخ ورود فرستاده می‌شود.") },
  { name: "csrf", status: "419", title: T("Expired token", "انقضای توکن"), text: T("The token expires midway and has to be refreshed silently.", "توکن وسط کار منقضی می‌شود و باید بی‌صدا تازه شود.") },
  { name: "session", status: "401", title: T("Host session ended", "پایان نشست میزبان"), text: T("The host must sign in again without losing the request.", "ورود دوباره لازم است، بدون از دست رفتن درخواست.") },
  { name: "price", status: "409", title: T("Price change during booking", "تغییر قیمت هنگام رزرو"), text: T("The host changes the price while you still see the old total.", "میزبان قیمت را عوض می‌کند و شما مبلغ قدیمی را دارید.") },
  { name: "lost", status: T("Lost", "قطع"), title: T("Lost server response", "گم شدن پاسخ سرور"), text: T("The booking is saved, but the response never arrives. It must not be saved twice.", "رزرو ثبت می‌شود ولی پاسخ نمی‌رسد؛ نباید دوبار ثبت شود.") },
];

type TabId = "live" | "bugs";
const tabs = (): { id: TabId; label: string }[] => [
  { id: "live", label: T("Errors and requests", "خطاها و درخواست‌ها") },
  { id: "bugs", label: T("Code before and after", "کد قبل و بعد") },
];

export function ApiConsole({ state, open, onToggle }: { state: BookingState; open: boolean; onToggle: () => void }) {
  const [tab, setTab] = useState<TabId>("live");

  if (!open) {
    return (
      <button
        type="button"
        onClick={onToggle}
        className="fixed bottom-24 start-4 z-30 flex min-h-12 items-center gap-2 rounded-full bg-night px-4 text-sm font-semibold text-white shadow-lift transition-transform hover:-translate-y-0.5 lg:bottom-5"
      >
        <Terminal className="size-5" aria-hidden />
        <span className="sm:hidden">{T("API console", "کنسول API")}</span>
        <span className="max-sm:hidden">{T("Laravel API simulator and error log", "کنسول شبیه‌ساز API لاراول و لاگ خطاها")}</span>
      </button>
    );
  }

  return (
    <section data-console aria-label={T("API console", "کنسول API")} className="fixed inset-x-0 bottom-0 z-40 flex h-(--console-height) animate-rise flex-col rounded-t-2xl bg-night text-slate-100 shadow-lift">
      <header className="flex items-center gap-1 border-b border-night-line px-3 sm:px-5">
        <div role="tablist" aria-label={T("Console sections", "بخش‌های کنسول")} className="flex flex-1">
          {tabs().map(({ id, label }) => (
            <button key={id} type="button" role="tab" id={`tab-${id}`} aria-controls={`panel-${id}`} aria-selected={tab === id} onClick={() => setTab(id)} className="min-h-12 border-b-2 border-transparent px-3 text-sm font-semibold text-slate-300 hover:text-white aria-selected:border-emerald-400 aria-selected:text-white">
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={onToggle} aria-label={T("Close console", "بستن کنسول")} className="grid size-11 place-items-center rounded-full hover:bg-white/10">
          <X className="size-5" aria-hidden />
        </button>
      </header>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto lg:overflow-hidden">
        {tab === "live" ? <LiveTab state={state} /> : <BugsTab state={state} />}
      </div>
    </section>
  );
}

function LiveTab({ state }: { state: BookingState }) {
  const [openId, setOpenId] = useState<number | null>(null);
  return (
    <div className="grid h-full lg:grid-cols-[25rem_1fr]">
      <div className="border-night-line p-4 lg:overflow-y-auto lg:border-e">
        {state.hasSimulator ? (
          <>
            <p className="mb-3 text-xs text-slate-300">{T("Each button causes a real failure on the simulated server. Watch how the page and its requests respond.", "هر دکمه یک خطای واقعی در سرور شبیه‌سازی‌شده می‌سازد. واکنش صفحه و درخواست‌ها را ببینید.")}{T(" Amounts in the API are in Iranian toman; the page shows them in US dollars at a fixed sample rate.", "")}</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
              {scenarios().map(({ name, status, title, text }) => (
                <button
                  key={name}
                  type="button"
                  disabled={state.runningScenario !== null || !state.calendar}
                  onClick={() => state.runScenario(name)}
                  className="flex items-center gap-3 rounded-xl border border-night-line bg-white/5 p-3 text-start transition-colors hover:border-emerald-400/60 hover:bg-white/10 disabled:cursor-wait disabled:opacity-60"
                >
                  <span className="grid h-8 w-12 shrink-0 place-items-center rounded-lg bg-amber-400/15 text-xs font-bold text-amber-300">
                    {state.runningScenario === name ? <LoaderCircle className="size-4 animate-spin" aria-label={T("Running", "در حال اجرا")} /> : status}
                  </span>
                  <span className="text-sm font-semibold">
                    {title}
                    <span className="block text-xs font-normal leading-5 text-slate-300">{text}</span>
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-300">{T("This version is connected to the real Laravel API. Real requests are logged next to this section, and simulated failures are turned off.", "این نسخه به API واقعی Laravel وصل است. درخواست‌های واقعی در کنار همین بخش ثبت می‌شوند و خطاهای شبیه‌سازی‌شده خاموش‌اند.")}</p>
        )}
      </div>
      <div className="p-4 lg:overflow-y-auto">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-bold">{T("Recent requests", "درخواست‌های اخیر")}</h3>
          <button type="button" onClick={state.clearLog} className="flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs text-slate-300 hover:bg-white/10 hover:text-white">
            <Trash2 className="size-4" aria-hidden /> {T("Clear", "پاک کردن")}
          </button>
        </div>
        {state.log.length === 0 && <p className="rounded-xl border border-dashed border-night-line p-6 text-center text-sm text-slate-300">{T("No requests yet. Choose dates or run a failure.", "هنوز درخواستی نیست. تاریخ انتخاب کنید یا یک خطا را اجرا کنید.")}</p>}
        <ul className="grid gap-1.5" dir="ltr">
          {state.log.map((exchange) => (
            <Entry key={exchange.id} exchange={exchange} open={openId === exchange.id} onToggle={() => setOpenId(openId === exchange.id ? null : exchange.id)} />
          ))}
        </ul>
      </div>
    </div>
  );
}

const statusColor = (status: number | null): string => (status === null ? "text-rose-300" : status < 300 ? "text-emerald-300" : status < 500 ? "text-amber-300" : "text-rose-300");

function Entry({ exchange, open, onToggle }: { exchange: Exchange; open: boolean; onToggle: () => void }) {
  return (
    <li className="overflow-hidden rounded-lg border border-night-line bg-black/20">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-11 w-full items-center gap-3 px-3 text-left font-mono text-xs hover:bg-white/5">
        <span className={`w-9 shrink-0 font-bold ${statusColor(exchange.status)}`}>{exchange.status ?? "LOST"}</span>
        <span className="w-11 shrink-0 text-sky-300">{exchange.method}</span>
        <span className="min-w-0 flex-1 truncate">{exchange.path.split("?")[0]}</span>
        {exchange.note && (
          <span dir={T("ltr", "rtl")} className="hidden shrink-0 rounded bg-white/10 px-2 py-0.5 font-sans sm:block">
            {exchange.note}
          </span>
        )}
        <span className="shrink-0 text-slate-400">{exchange.ms} ms</span>
        <ChevronDown className={`size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div className="grid gap-px bg-night-line xl:grid-cols-2">
          <Json title="Request" value={{ headers: exchange.requestHeaders, ...(exchange.requestBody ? { body: exchange.requestBody } : {}) }} />
          <Json title="Response" value={exchange.status === null ? "No response reached the browser" : exchange.responseBody} />
        </div>
      )}
    </li>
  );
}

const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/g;

/** Small highlighter that returns React nodes, so response text is never treated as HTML. */
function highlight(source: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const match of source.matchAll(TOKEN)) {
    nodes.push(source.slice(last, match.index));
    const [text, string, colon, word] = match;
    nodes.push(
      <span key={match.index} className={string ? (colon ? "text-sky-300" : "text-emerald-300") : word ? "text-fuchsia-300" : "text-amber-200"}>
        {text}
      </span>,
    );
    last = match.index + text.length;
  }
  nodes.push(source.slice(last));
  return nodes;
}

/** The availability answer has 181 days; show the start and say how many are left. */
function shorten(value: unknown): unknown {
  if (value && typeof value === "object" && "data" in value && Array.isArray(value.data) && value.data.length > 6)
    return { ...value, data: [...value.data.slice(0, 4), `… ${value.data.length - 4} more`] };
  return value;
}

function Json({ title, value }: { title: string; value: unknown }) {
  return (
    <div className="min-w-0 bg-night p-3">
      <p className="mb-1 font-mono text-xs text-slate-400">{title}</p>
      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-5">{highlight(JSON.stringify(shorten(value), null, 2) ?? "")}</pre>
    </div>
  );
}

function BugsTab({ state }: { state: BookingState }) {
  const { range, property, quote } = state;
  const compare =
    range.checkIn && range.checkOut && property && quote
      ? { wrong: legacyNightsTotal(range.checkIn, range.checkOut, property.base_price, property.weekend_price), right: quote.regular.amount + quote.peak.amount, nights: quote.nights_count }
      : null;

  return (
    <div className="grid gap-4 p-4 lg:h-full lg:overflow-y-auto xl:grid-cols-2">
      {bugs().map((bug) => (
        <article key={bug.id} className="min-w-0 rounded-xl border border-night-line bg-white/5 p-4">
          <h3 className="flex items-center gap-2 font-bold">
            <Bug className="size-4 text-amber-300" aria-hidden /> {bug.title}
          </h3>
          <p className="mt-1 text-sm">{bug.symptom}</p>
          <p className="text-sm text-slate-300">{T("Cause:", "علت:")} {bug.cause}</p>
          {bug.id === "price" && (
            <p className="mt-2 rounded-lg bg-black/25 p-2.5 text-sm">
              {compare ? (
                <>
                  {T(`For your ${counted(compare.nights, "night", "شب")}, the old code charges `, `برای ${counted(compare.nights, "night", "شب")} انتخابی شما: کد قدیمی `)}
                  <strong className="text-amber-300">{money(compare.wrong)}</strong>
                  {T(" and the correct code charges ", "، کد درست ")}
                  <strong className="text-emerald-300">{money(compare.right)}</strong>
                  {T(".", "")}
                </>
              ) : (
                T("Choose dates in the calendar to see the price difference for your stay.", "در تقویم تاریخ انتخاب کنید تا اختلاف قیمت همان تاریخ را اینجا ببینید.")
              )}
            </p>
          )}
          <Code label={T("Before", "قبل")} tone="text-amber-300" code={bug.before} />
          <Code label={T("After", "بعد")} tone="text-emerald-300" code={bug.after} />
          <p className="mt-3 text-sm text-slate-300">{bug.proof}</p>
          <a href={bug.link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-emerald-300 hover:underline">
            {T("View the file on GitHub", "دیدن فایل در گیت‌هاب")} <ExternalLink className="size-4" aria-hidden />
          </a>
        </article>
      ))}
    </div>
  );
}

function Code({ label, tone, code }: { label: string; tone: string; code: string }) {
  return (
    <div className="mt-3">
      <p className={`text-xs font-bold ${tone}`}>{label}</p>
      <pre dir="ltr" tabIndex={0} className="mt-1 overflow-x-auto rounded-lg bg-black/35 p-3 text-left font-mono text-xs leading-5">
        {code}
      </pre>
    </div>
  );
}
