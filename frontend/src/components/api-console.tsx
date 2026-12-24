"use client";

import { Bug, ChevronDown, ExternalLink, LoaderCircle, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Exchange } from "@/lib/api/client";
import { bugs, legacyNightsTotal } from "@/lib/bugs";
import type { Mounted, TraceEntry } from "@/lib/demo-kit.js";
import { counted, money } from "@/lib/format";
import { getKit, inspectorTabs, scenarios, type InspectorTab } from "@/lib/kit";
import { T } from "@/lib/lang";
import type { BookingState } from "@/lib/use-booking";
import { wire } from "@/lib/wire";

export function ApiConsole({ state, tab, onTab: setTab, onClose }: { state: BookingState; tab: InspectorTab; onTab: (tab: InspectorTab) => void; onClose: () => void }) {
  const list = useRef<HTMLDivElement>(null);

  return (
    <section
      data-console
      aria-label={T("System & Security Inspector", "بازرس سیستم و امنیت")}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        const buttons = [...(list.current?.querySelectorAll("button") ?? [])];
        const at = buttons.indexOf(event.target as HTMLButtonElement);
        if (at < 0) return;
        const next = (at + (event.key === T("ArrowRight", "ArrowLeft") ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next].focus();
        setTab(inspectorTabs()[next].id);
      }}
      className="screen-only fixed inset-x-0 bottom-0 z-40 flex h-(--console-height) animate-rise flex-col rounded-t-2xl bg-night text-slate-100 shadow-lift"
    >
      <header className="flex items-center gap-1 border-b border-night-line px-1 sm:px-5">
        <p className="me-3 text-sm font-bold max-lg:hidden"><span aria-hidden dir="ltr" className="font-mono text-emerald-300">&gt;_</span> {T("System & Security Inspector", "بازرس سیستم و امنیت")}</p>
        <div ref={list} role="tablist" aria-label={T("Inspector sections", "بخش‌های بازرس")} className="flex min-w-0 flex-1 overflow-x-auto">
          {inspectorTabs().map(({ id, label }) => (
            <button key={id} type="button" role="tab" autoFocus={tab === id} tabIndex={tab === id ? 0 : -1} id={`tab-${id}`} aria-controls={`panel-${id}`} aria-selected={tab === id} onClick={() => setTab(id)} className="min-h-12 shrink-0 border-b-2 border-transparent px-3 text-sm font-semibold text-slate-300 -outline-offset-2 hover:text-white aria-selected:border-emerald-400 aria-selected:text-white">
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} aria-label={T("Close inspector", "بستن بازرس")} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10">
          <X className="size-5" aria-hidden />
        </button>
      </header>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className={`min-h-0 flex-1 overflow-y-auto ${tab === "live" ? "lg:overflow-hidden" : ""}`}>
        {tab === "trace" && <TraceTab state={state} />}
        {tab === "live" && <LiveTab state={state} />}
        {tab === "bugs" && <BugsTab state={state} />}
        {tab === "audit" && <AuditTab />}
      </div>
    </section>
  );
}

const clock = (at: number) => new Intl.DateTimeFormat(T("en-US", "fa-IR"), { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(at);

/** The shared trace viewer of the portfolio demos, fed with the requests of this page. */
function TraceTab({ state: { log, clearLog } }: { state: BookingState }) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<Mounted | null>(null);
  const current = useRef({ log, clearLog });

  useEffect(() => {
    view.current = getKit().mountTrace(host.current!, {
      list: () => current.current.log.map(wire).map((one): TraceEntry => ({ ...one, at: clock(one.at), responseBody: shorten(one.responseBody) })),
      clear: () => current.current.clearLog(), file: "villa-api-trace.json", baseUrl: "https://api.example.com",
    });
  }, []);
  useEffect(() => {
    current.current = { log, clearLog };
    view.current?.refresh();
  }, [log, clearLog]);

  return <div ref={host} className="p-4" />;
}

function AuditTab() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    getKit().mountAudit(host.current!);
  }, []);
  return <div ref={host} className="p-4" />;
}

function LiveTab({ state }: { state: BookingState }) {
  const [openId, setOpenId] = useState<number | null>(null);
  return (
    <div className="grid h-full lg:grid-cols-[25rem_1fr]">
      <div className="border-night-line p-4 lg:overflow-y-auto lg:border-e">
        {state.hasSimulator ? (
          <>
            <p className="mb-3 text-xs text-slate-300">{T("Each button causes a real failure on the simulated server. Watch how the page and its requests respond.", "هر دکمه یک خطای واقعی در سرور شبیه‌سازی‌شده می‌سازد. واکنش صفحه و درخواست‌ها را ببینید.")}</p>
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
          {state.log.map(wire).map((exchange) => (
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
