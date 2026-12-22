import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ApiError, createApiClient, type Exchange } from "../src/lib/api/client";
import { createSimulator } from "../src/lib/api/simulator";
import { addDays, fromJalali, jalaliMonthLength, nightsOf, todayInTehran, toJalali } from "../src/lib/dates";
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

test("the log hides phone numbers", async () => {
  const { api, log } = setup();
  await api.reserve(guest, "e".repeat(32));
  assert.ok(!JSON.stringify(log).includes("۰۹۱۲۰۰۰۰۰۰۰"));
});
