"use client";

import { ChevronLeft, ChevronRight, Eraser } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { addDays, shiftMonth, type IsoDate } from "@/lib/dates";
import { compactPrice, dateText, dayNumber, money, monthTitle, rangeText, weekHeader } from "@/lib/format";
import { getLang, retell, T } from "@/lib/lang";
import { calendarDate, daysOfMonth, weekColumn, type CalendarMonth } from "@/lib/local-calendar";
import { weekendText } from "@/lib/market";
import { isPeak } from "@/lib/pricing";
import { lastCheckOut, type Calendar as CalendarData, type Range } from "@/lib/stay";
import type { CalendarNight } from "@/lib/types";
import type { BookingState } from "@/lib/use-booking";
import { NightEditor } from "./host-panel";

const MONTHS_AHEAD = 4;
const monthIndex = ({ year, month }: CalendarMonth) => year * 12 + month;

export function BookingCalendar({ state }: { state: BookingState }) {
  const { calendar, today, range, notice, hostMode } = state;

  return (
    <section id="calendar" aria-labelledby="calendar-title" className="rounded-2xl border border-line bg-surface p-4 shadow-soft sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="calendar-title" className="text-lg font-bold">
            {hostMode ? T("Manage calendar", "مدیریت تقویم") : T("Your dates", "تاریخ اقامت")}
          </h2>
          <p className="text-sm text-muted" aria-live="polite">
            {hostMode
              ? T("Select a night to close it, open it, or change its price.", "یک شب را بزنید تا آن را ببندید، باز کنید یا قیمتش را عوض کنید.")
              : range.checkIn && range.checkOut
                ? rangeText(range.checkIn, range.checkOut, true)
                : range.checkIn
                  ? T(`Check-in: ${dateText(range.checkIn, true)}. Now choose your check-out day.`, `ورود ${dateText(range.checkIn, true)}؛ حالا روز خروج را بزنید.`)
                  : T("Choose your check-in day, then your check-out day.", "روز ورود و بعد روز خروج را بزنید.")}
          </p>
        </div>
        {!hostMode && range.checkIn && (
          <button type="button" onClick={state.clearRange} className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-pine hover:bg-pine-soft">
            <Eraser className="size-4" aria-hidden />
            {T("Clear", "پاک کردن")}
          </button>
        )}
      </div>

      {calendar && today ? (
        <Months key={getLang()} state={state} calendar={calendar} today={today} />
      ) : state.loadError ? (
        <div role="alert" className="mt-6 rounded-xl bg-danger-soft p-5 text-center text-sm">
          {T("The calendar could not be loaded.", "تقویم بارگذاری نشد.")}{" "}
          <button type="button" onClick={state.retryLoad} className="min-h-11 font-bold text-pine underline">
            {T("Try again", "تلاش دوباره")}
          </button>
        </div>
      ) : (
        <CalendarSkeleton />
      )}

      <p role="alert" className={notice ? "mt-4 rounded-xl bg-copper-soft px-4 py-3 text-sm text-copper" : "sr-only"}>
        {retell(notice)}
      </p>

      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-4 text-xs text-muted">
        <li>{T("Nightly prices in US dollars", "قیمت هر شب به میلیون تومان")}</li>
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded bg-copper-soft ring-1 ring-copper/40" aria-hidden /> {T(`Weekend (${weekendText(state.simulated)}) or holiday: 2-night minimum`, "آخر هفته (چهارشنبه و پنجشنبه) یا تعطیل؛ حداقل ۲ شب")}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="text-muted line-through">{T("12", "۱۲")}</span> {T("Unavailable", "پر شده")}
        </li>
      </ul>
    </section>
  );
}

function CalendarSkeleton() {
  return (
    <div className="mt-6 grid gap-8 md:grid-cols-2" aria-label={T("Loading calendar", "در حال بارگذاری تقویم")} role="status">
      {[0, 1].map((month) => (
        <div key={month} className={`grid animate-pulse grid-cols-7 gap-1 ${month ? "max-md:hidden" : ""}`}>
          {Array.from({ length: 42 }, (_, i) => (
            <span key={i} className="h-13 rounded-lg bg-canvas" />
          ))}
        </div>
      ))}
    </div>
  );
}

function Months({ state, calendar, today }: { state: BookingState; calendar: CalendarData; today: IsoDate }) {
  const { range, hostMode, flashed } = state;
  const first = useMemo(() => calendarDate(today), [today]);
  const [month, setMonth] = useState<CalendarMonth>(() => {
    const { year, month } = range.checkIn ? calendarDate(range.checkIn) : first;
    return { year, month };
  });
  const [hovered, setHovered] = useState<IsoDate | null>(null);
  const [editing, setEditing] = useState<IsoDate | null>(null);
  const [focusDay, setFocusDay] = useState<IsoDate | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);

  // When a date is chosen elsewhere (a suggestion, a scenario), bring its month into view.
  const [seenCheckIn, setSeenCheckIn] = useState(range.checkIn);
  if (range.checkIn !== seenCheckIn) {
    setSeenCheckIn(range.checkIn);
    if (range.checkIn) {
      const target = calendarDate(range.checkIn);
      const distance = monthIndex(target) - monthIndex(month);
      if (distance < 0 || distance > 1) setMonth({ year: target.year, month: target.month });
    }
  }

  useEffect(() => {
    if (!moveFocus.current || !focusDay) return;
    moveFocus.current = false;
    grid.current?.querySelector<HTMLButtonElement>(`[data-date="${focusDay}"]`)?.focus();
  }, [focusDay, month]);

  const offset = monthIndex(month) - monthIndex(first);
  const months = [month, shiftMonth(month, 1)];
  const tabStop = focusDay ?? range.checkIn ?? (offset === 0 ? today : daysOfMonth(month)[0]);
  const limit = range.checkIn && !range.checkOut ? lastCheckOut(calendar, range.checkIn) : null;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const date = (event.target as HTMLElement).dataset.date;
    const forward = getLang() === "fa" ? -1 : 1; // Persian reads right to left.
    const steps: Record<string, number> = { ArrowRight: forward, ArrowLeft: -forward, ArrowDown: 7, ArrowUp: -7 };
    if (!date || !(event.key in steps)) return;
    event.preventDefault();
    const next = addDays(date, steps[event.key]);
    if (!calendar.has(next)) return;
    const target = calendarDate(next);
    const distance = monthIndex(target) - monthIndex(month);
    if (distance < 0) setMonth(shiftMonth(month, -1));
    // On phones only one month is visible, so the hidden second one is not enough.
    else if (distance > (window.matchMedia("(min-width: 48rem)").matches ? 1 : 0)) setMonth(shiftMonth(month, 1));
    moveFocus.current = true;
    setFocusDay(next);
    setHovered(next);
  }

  return (
    <div className="mt-4">
      <div className="mb-2 flex items-center justify-between">
        <MonthButton label={T("Previous month", "ماه قبل")} disabled={offset <= 0} onClick={() => setMonth(shiftMonth(month, -1))}>
          <ChevronRight className="size-5 ltr:rotate-180" aria-hidden />
        </MonthButton>
        <div className="grid flex-1 text-center font-bold md:grid-cols-2" aria-live="polite">
          {months.map((item, i) => (
            <span key={i} className={i ? "max-md:hidden" : ""}>
              {monthTitle(item)}
            </span>
          ))}
        </div>
        <MonthButton label={T("Next month", "ماه بعد")} disabled={offset >= MONTHS_AHEAD} onClick={() => setMonth(shiftMonth(month, 1))}>
          <ChevronLeft className="size-5 ltr:rotate-180" aria-hidden />
        </MonthButton>
      </div>

      <div ref={grid} className="grid gap-8 md:grid-cols-2" onKeyDown={onKeyDown} onMouseLeave={() => setHovered(null)}>
        {months.map((item, i) => {
          const days = daysOfMonth(item);
          return (
            <div key={`${item.year}-${item.month}`} className={i ? "max-md:hidden" : ""}>
              <div className="grid grid-cols-7 pb-1 text-center text-xs text-muted" aria-hidden>
                {weekHeader().map((name) => (
                  <span key={name}>{name}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-y-1" role="group" aria-label={monthTitle(item)}>
                {days.map((date, dayIndex) => (
                  <Day
                    key={date}
                    date={date}
                    column={dayIndex === 0 ? weekColumn(date) + 1 : undefined}
                    night={date < today ? undefined : calendar.get(date)}
                    range={hostMode ? { checkIn: editing, checkOut: null } : range}
                    previewEnd={hostMode ? null : hovered}
                    limit={hostMode ? null : limit}
                    hostMode={hostMode}
                    flashed={flashed.has(date)}
                    tabbable={date === tabStop}
                    onHover={setHovered}
                    onPick={(day) => {
                      setFocusDay(day);
                      if (hostMode) setEditing(day === editing ? null : day);
                      else state.pickDay(day);
                    }}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {hostMode && editing && calendar.has(editing) && (
        <NightEditor key={editing} state={state} night={calendar.get(editing)!} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function MonthButton({ label, children, ...props }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} className="grid size-11 place-items-center rounded-full border border-line hover:border-pine hover:text-pine disabled:cursor-not-allowed disabled:opacity-35" {...props}>
      {children}
    </button>
  );
}

type DayProps = {
  date: IsoDate;
  column?: number;
  night: CalendarNight | undefined;
  range: Range;
  previewEnd: IsoDate | null;
  limit: IsoDate | null;
  hostMode: boolean;
  flashed: boolean;
  tabbable: boolean;
  onHover: (date: IsoDate) => void;
  onPick: (date: IsoDate) => void;
};

function Day({ date, column, night, range, previewEnd, limit, hostMode, flashed, tabbable, onHover, onPick }: DayProps) {
  const style = column ? { gridColumnStart: column } : undefined;

  if (!night) {
    return (
      <span style={style} className="grid h-13 place-items-center text-sm text-muted">
        {dayNumber(date)}
      </span>
    );
  }

  const { checkIn, checkOut } = range;
  const end = checkOut ?? (checkIn && previewEnd && previewEnd > checkIn && limit && previewEnd <= limit ? previewEnd : null);
  const isStart = date === checkIn;
  const isEnd = date === end;
  const between = Boolean(checkIn && end && date > checkIn && date < end);
  const taken = night.status !== "available";
  // A taken night may still be the day this guest leaves.
  const checkOutOnly = taken && limit === date;
  const muted = taken && !checkOutOnly && !isEnd && !hostMode;
  const peak = isPeak(night.kind);
  const solid = isStart || (isEnd && Boolean(checkOut));

  const status = { available: "", booked: T("Unavailable", "پر شده"), blocked: hostMode ? T("Closed", "بسته") : T("Unavailable", "پر شده") }[night.status];
  const label = [dateText(date, true), taken ? status : money(night.price), night.label ?? (night.kind === "weekend" ? T("Weekend rate", "نرخ آخر هفته") : ""), isStart ? T("Check-in day", "روز ورود") : isEnd ? T("Check-out day", "روز خروج") : checkOutOnly ? T("Check-out only", "فقط برای خروج") : ""]
    .filter(Boolean)
    .join(T(", ", "، "));

  const band = between ? "bg-pine-soft" : end && isStart ? "from-transparent ltr:bg-linear-to-r rtl:bg-linear-to-l from-50% to-pine-soft to-50%" : end && isEnd ? "from-transparent ltr:bg-linear-to-l rtl:bg-linear-to-r from-50% to-pine-soft to-50%" : "";

  const face = solid
    ? "bg-pine text-on-pine"
    : isEnd
      ? "bg-pine-soft ring-2 ring-pine ring-inset"
      : between
        ? ""
        : taken && hostMode
          ? night.status === "blocked"
            ? "bg-night text-white"
            : "bg-line text-muted"
          : muted
            ? "text-muted"
            : peak
              ? "bg-copper-soft hover:ring-2 hover:ring-copper/50 hover:ring-inset"
              : "hover:bg-pine-soft";

  return (
    <div style={style} className={band}>
      <button
        type="button"
        data-date={date}
        tabIndex={tabbable ? 0 : -1}
        aria-label={label}
        aria-pressed={isStart || Boolean(isEnd && checkOut) || between}
        aria-disabled={muted}
        title={night.label ?? undefined}
        onMouseEnter={() => onHover(date)}
        onClick={() => onPick(date)}
        className={`flex h-13 w-full flex-col items-center justify-center rounded-xl leading-tight transition-colors duration-100 ${face} ${flashed ? "animate-flash" : ""}`}
      >
        <span className={`text-sm font-semibold ${muted ? "font-normal line-through" : ""}`}>{dayNumber(date)}</span>
        <span className={`mt-0.5 text-[0.6875rem] ${solid ? "text-on-pine" : hostMode && night.status === "blocked" ? "text-white/90" : peak && !muted ? "font-semibold text-copper" : "text-muted"}`}>
          {taken && (hostMode || !isEnd) ? (hostMode ? (night.status === "blocked" ? T("Closed", "بسته") : T("Booked", "رزرو")) : checkOutOnly ? T("Out", "خروج") : T("Taken", "پر")) : compactPrice(night.price)}
        </span>
      </button>
    </div>
  );
}
