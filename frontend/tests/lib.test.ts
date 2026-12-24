import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ApiError, createApiClient, type Exchange } from "../src/lib/api/client";
import { createSimulator } from "../src/lib/api/simulator";
import { addDays, fromJalali, jalaliMonthLength, nightsOf, todayInTehran, toJalali } from "../src/lib/dates";
import { counted, dateText, fullDate, isPhone, money, monthTitle, normalizePhone, rangeText } from "../src/lib/format";
import { setLang } from "../src/lib/lang";
import { calendarDate, daysOfMonth, weekColumn } from "../src/lib/local-calendar";
import { CALIFORNIA, IRAN } from "../src/lib/market";
import { wire } from "../src/lib/wire";
import { calculateQuote, isWeekendNight } from "../src/lib/pricing";
import { checkRange, EMPTY_RANGE, nearestAlternative, selectDay, type Calendar } from "../src/lib/stay";
import type { CalendarNight } from "../src/lib/types";

const contract = JSON.parse(readFileSync(new URL("../../contracts/pricing-cases.json", import.meta.url), "utf8"));
const NOW = new Date("2026-12-22T08:30:00Z");

test("Jalali conversion matches the platform calendar for 40 years", () => {
  const intl = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", { timeZone: "UTC", year: "numeric", month: "numeric", day: "numeric" });
  for (let day = "2010-01-01"; day < "2050-01-01"; day = addDays(day, 1)) {
    const parts = Object.fromEntries(intl.formatToParts(new Date(`${day}T00:00:00Z`)).map((p) => [p.type, p.value]));
    const jalali = toJalali(day);
    assert.deepEqual([jalali.year, jalali.month, jalali.day], [Number(parts.year), Number(parts.month), Number(parts.day)], day);
    assert.equal(fromJalali(jalali), day);
  }
  assert.equal(jalaliMonthLength(1403, 12), 30);
  assert.equal(jalaliMonthLength(1405, 12), 29);
});

test("today follows Tehran, not the device", () => {
  assert.equal(todayInTehran(new Date("2026-12-22T20:29:59Z")), "2026-12-22");
  assert.equal(todayInTehran(new Date("2026-12-22T20:30:00Z")), "2026-12-23");
});

test("English shows Gregorian dates and dollars, Persian shows Jalali dates and toman", () => {
  assert.equal(dateText("2027-01-06"), "January 6");
  assert.equal(rangeText("2027-01-06", "2027-01-08", true), "Wed, Jan 6 – Fri, Jan 8");
  assert.equal(fullDate("2027-01-06"), "Wed, Jan 6, 2027");
  assert.equal(money(4_800_000), "$192");
  assert.equal(money(1_440_000), "$57.60");
  assert.equal(counted(1, "night", "شب"), "1 night");
  assert.equal(counted(2, "night", "شب"), "2 nights");
  try {
    setLang("fa");
    assert.equal(dateText("2027-01-06", true), "چهارشنبه ۱۶ دی");
    assert.equal(money(4_800_000), "۴٬۸۰۰٬۰۰۰ تومان");
  } finally {
    setLang("en");
  }
});

test("each calendar covers its month exactly once, in the right columns", () => {
  assert.deepEqual([daysOfMonth({ year: 2027, month: 2 }).length, daysOfMonth({ year: 2028, month: 2 }).length], [28, 29]);
  assert.equal(monthTitle(calendarDate("2027-01-06")), "January 2027");
  assert.equal(weekColumn("2027-01-03"), 0); // a Sunday
  try {
    setLang("fa");
    const month = daysOfMonth(calendarDate("2027-01-06"));
    assert.deepEqual([month[0], month.length], ["2026-12-22", 30]);
    assert.equal(weekColumn("2027-01-02"), 0); // a Saturday
  } finally {
    setLang("en");
  }
});

test("phone numbers: Iranian mobiles and international numbers", () => {
  assert.equal(normalizePhone("+1 (202) 555-0123"), "+12025550123");
  for (const good of ["09121234567", "۰۹۱۲۱۲۳۴۵۶۷", "+1 202 555 0123", "+447700900123"]) assert.ok(isPhone(good), good);
  for (const bad of ["", "12345", "0912123456", "+0123456789", "call me"]) assert.ok(!isPhone(bad), bad);
});

for (const item of contract.cases) {
  test(`pricing contract: ${item.name}`, () => {
    const property = { ...contract.property, ...item.property };
    const quote = calculateQuote(property, item.check_in, item.check_out, item.guests, item.voucher ? contract.voucher : null, (night) =>
      contract.holidays[night]
        ? { price: contract.holidays[night], kind: "holiday" }
        : isWeekendNight(night)
          ? { price: property.weekend_price, kind: "weekend" }
          : { price: property.base_price, kind: "base" },
    );
    for (const [key, value] of Object.entries(item.expect)) assert.deepEqual(quote[key as keyof typeof quote], value, key);
  });
}

const calendarWith = (taken: string[]): Calendar =>
  new Map(
    nightsOf("2027-01-01", "2027-03-01").map((date): [string, CalendarNight] => [
      date,
      { date, price: 1, label: null, kind: isWeekendNight(date) ? "weekend" : "base", status: taken.includes(date) ? "booked" : "available" },
    ]),
  );

test("two-click selection", () => {
  const calendar = calendarWith(["2027-01-06"]);
  const first = selectDay(calendar, EMPTY_RANGE, "2027-01-04");
  assert.deepEqual(first.range, { checkIn: "2027-01-04", checkOut: null });
  // The taken night can still be a check-out day.
  assert.deepEqual(selectDay(calendar, first.range, "2027-01-06").range, { checkIn: "2027-01-04", checkOut: "2027-01-06" });
  // A stay cannot jump over it.
  assert.equal(selectDay(calendar, first.range, "2027-01-07").problem, "occupied");
  // An earlier day starts again, and the same day clears.
  assert.deepEqual(selectDay(calendar, first.range, "2027-01-02").range, { checkIn: "2027-01-02", checkOut: null });
  assert.deepEqual(selectDay(calendar, first.range, "2027-01-04").range, EMPTY_RANGE);
  assert.equal(selectDay(calendar, EMPTY_RANGE, "2027-01-06").problem, "occupied");
});

test("range rules and alternatives", () => {
  const calendar = calendarWith(["2027-01-06", "2027-01-07"]);
  assert.equal(checkRange(calendar, "2027-01-13", "2027-01-14"), "minimum");
  assert.equal(checkRange(calendar, "2027-01-13", "2027-01-12"), "order");
  assert.deepEqual(nearestAlternative(calendar, "2027-01-06", 2), { checkIn: "2027-01-08", checkOut: "2027-01-10" });
});

function setup() {
  const log: Exchange[] = [];
  const simulator = createSimulator({ latency: 0, now: () => NOW });
  return { log, simulator, api: createApiClient(simulator.transport, (exchange) => log.push(exchange)) };
}

const stay = { property_code: "VB-804", check_in: "2027-01-10", check_out: "2027-01-12", adults: 2, children: 0, voucher: null };
const guest = { ...stay, guest_name: "مهمان نمونه", guest_phone: "۰۹۱۲۰۰۰۰۰۰۰", expected_total: 13_200_000 };
const failure = (status: number, code: string) => (error: unknown) => error instanceof ApiError && error.status === status && error.code === code;

test("a stale CSRF token is refreshed once and the request repeated", async () => {
  const { api, simulator, log } = setup();
  await api.calculatePrice(stay);
  simulator.scenarios.expireCsrfToken();
  log.length = 0;
  assert.equal((await api.calculatePrice(stay)).grand_total, 13_200_000);
  assert.deepEqual(log.map((entry) => entry.status), [419, 204, 200]);
});

test("requests that fail together share one refresh", async () => {
  const { api, simulator, log } = setup();
  await api.calculatePrice(stay);
  simulator.scenarios.expireCsrfToken();
  log.length = 0;
  await Promise.all([api.calculatePrice(stay), api.calculatePrice(stay), api.calculatePrice(stay)]);
  assert.equal(log.filter((entry) => entry.path === "/sanctum/csrf-cookie").length, 1);
});

test("a lost response is retried with the same key and books once", async () => {
  const { api, simulator, log } = setup();
  simulator.scenarios.loseNextReply();
  const booking = await api.reserve(guest, "k".repeat(32));
  const attempts = log.filter((entry) => entry.path.endsWith("/reserve"));
  assert.deepEqual(attempts.map((entry) => entry.status), [null, 200]);
  assert.equal(booking.status, "held");
});

test("two guests racing for the same nights: one wins, one gets 409", async () => {
  const { api } = setup();
  const results = await Promise.allSettled([api.reserve(guest, "a".repeat(32)), api.reserve(guest, "b".repeat(32))]);
  assert.deepEqual(results.map((result) => result.status).sort(), ["fulfilled", "rejected"]);
  await assert.rejects(api.reserve(guest, "c".repeat(32)), failure(409, "DATES_UNAVAILABLE"));
});

test("a changed price is never charged silently", async () => {
  const { api, simulator } = setup();
  simulator.scenarios.hostRaisesPrice("2027-01-10");
  await assert.rejects(api.reserve(guest, "d".repeat(32)), failure(409, "PRICE_CHANGED"));
});

test("host changes need a session and reach the guest calendar", async () => {
  const { api } = setup();
  await assert.rejects(api.updateNight("VB-804", "2027-01-10", { blocked: true }), failure(401, "HTTP_401"));
  await api.hostLogin("host@example.com", "x");
  await api.updateNight("VB-804", "2027-01-10", { blocked: true });
  await api.updateWeekendPrice("VB-804", 8_000_000);
  const days = await api.availability("VB-804", "2027-01-10", "2027-01-13");
  assert.equal(days[0].status, "blocked");
  assert.equal(days[3].price, 8_000_000);
});

test("invalid dates return 422 with field errors", async () => {
  const { api } = setup();
  await assert.rejects(api.calculatePrice({ ...stay, check_out: "2027-01-08" }), (error) => error instanceof ApiError && error.status === 422 && "check_out" in error.fields);
  await assert.rejects(api.calculatePrice({ ...stay, check_in: "2027-02-31" }), (error) => error instanceof ApiError && "check_in" in error.fields);
});

test("every request asks for the language of the page", async () => {
  const { api, log } = setup();
  await assert.rejects(api.calculatePrice({ ...stay, check_out: "2027-01-08" }), /after the check-in date/);
  assert.ok(log.every((entry) => entry.requestHeaders["Accept-Language"] === "en"));
});

test("the log hides phone numbers", async () => {
  const { api, log } = setup();
  await api.reserve(guest, "e".repeat(32));
  assert.ok(!JSON.stringify(log).includes("۰۹۱۲۰۰۰۰۰۰۰"));
});

test("a request limit says how long to wait", async () => {
  const { api, simulator, log } = setup();
  simulator.scenarios.limitRequests();
  await assert.rejects(api.calculatePrice(stay), (error) => error instanceof ApiError && error.status === 429 && error.retryAfter === 8);
  assert.deepEqual(log[log.length - 1].responseHeaders, { "Retry-After": "8" });
});

test("a bot is blocked after five tries and holds no dates", async () => {
  const { api, simulator, log } = setup();
  simulator.scenarios.setAttack(true);
  for (let tries = 0; tries < 9; tries++) await assert.rejects(api.reserve({ ...guest, guest_phone: "000" }, "x".repeat(32)));
  assert.deepEqual(log.filter((entry) => entry.path.endsWith("/reserve")).map((entry) => entry.status), [422, 422, 422, 422, 422, 403, 403, 403, 403]);
  simulator.scenarios.setAttack(false);
  assert.equal((await api.reserve(guest, "y".repeat(32))).status, "held");
});

test("the simulated villa in California has its own weekend, holidays, and code", async () => {
  let market = CALIFORNIA;
  const simulator = createSimulator({ latency: 0, now: () => NOW, market: () => market });
  const api = createApiClient(simulator.transport);
  const kinds = async () => (await api.availability("VB-804", "2027-01-06", "2027-01-10")).map((night) => night.kind);
  assert.deepEqual(await kinds(), ["base", "base", "weekend", "weekend", "base"]);
  const [eve, , , , sunday] = [...(await api.availability("VB-804", "2026-12-31", "2026-12-31")), 0, 0, 0, ...(await api.availability("VB-804", "2027-02-14", "2027-02-14"))] as CalendarNight[];
  assert.deepEqual([eve.label, sunday.label], ["New Year", "Presidents’ Day weekend"]);
  assert.equal((await api.calculatePrice({ ...stay, voucher: "stay10" })).voucher, "STAY10");
  // The same code still counts after a change of language.
  market = IRAN;
  assert.deepEqual(await kinds(), ["weekend", "weekend", "base", "base", "base"]);
  assert.equal((await api.calculatePrice({ ...stay, voucher: "STAY10" })).discount, 960_000);
});

test("the English trace shows dollars and no Persian", async () => {
  const { api, log } = setup();
  try {
    setLang("fa");
    await assert.rejects(api.calculatePrice({ ...stay, check_out: "2027-01-08" }));
  } finally {
    setLang("en");
  }
  await assert.rejects(api.calculatePrice({ ...stay, check_out: "2027-01-08" }));
  await api.calculatePrice(stay);
  const shown = JSON.stringify(log.map(wire));
  assert.doesNotMatch(shown, /[\u0600-\u06ff]/);
  assert.match(shown, /"grand_total":528/);
});
