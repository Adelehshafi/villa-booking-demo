import type { Exchange } from "./api/client";
import { toLocalAmount } from "./format";
import { getLang, retell } from "./lang";

const MONEY = new Set([
  "price", "base_price", "weekend_price", "extra_guest_fee", "extra_guests_fee", "cleaning_fee", "damage_deposit", "amount", "discount", "stay_total", "grand_total",
  "pay_now", "pay_at_check_in", "expected_total", "current_total",
]);

const convert = (value: unknown, key = ""): unknown => {
  if (typeof value === "number") return MONEY.has(key) ? toLocalAmount(value) : value;
  if (Array.isArray(value)) return value.map((item) => convert(item));
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, convert(item, name)]));
};

/** A logged request in the language and currency of the page. The API itself stores whole toman. */
export function wire(exchange: Exchange): Exchange {
  const told = { ...exchange, note: exchange.note && retell(exchange.note), responseBody: retell(exchange.responseBody) };
  return getLang() === "fa" ? told : { ...told, requestBody: convert(told.requestBody), responseBody: convert(told.responseBody) };
}
