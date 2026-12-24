import { nightsOf, weekday, type IsoDate } from "./dates";
import type { NightKind, PropertyRates, Quote, Voucher } from "./types";

/**
 * Mirror of App\Services\PricingService, used only to show a price at once while the
 * server calculates the real one. Both sides run contracts/pricing-cases.json.
 */

/** Nights of Wednesday and Thursday, as on the server. `getDay() === 0 || 6` would be the wrong weekend. */
const WEEKEND_NIGHTS: readonly number[] = [3, 4];
const UPFRONT_PERCENT = 50;

export const isWeekendNight = (date: IsoDate, weekendNights = WEEKEND_NIGHTS): boolean => weekendNights.includes(weekday(date));
export const isPeak = (kind: NightKind): boolean => kind === "weekend" || kind === "holiday";

export type NightRate = { price: number; kind: NightKind };

export function calculateQuote(
  property: PropertyRates,
  checkIn: IsoDate,
  checkOut: IsoDate,
  guests: number,
  voucher: Voucher | null,
  rateOf: (night: IsoDate) => NightRate,
): Quote {
  const nights = nightsOf(checkIn, checkOut).map((date) => {
    const { price, kind } = rateOf(date);
    return { date, price, kind };
  });

  const group = (peak: boolean) => {
    const members = nights.filter((night) => isPeak(night.kind) === peak);
    return { count: members.length, amount: members.reduce((sum, night) => sum + night.price, 0) };
  };

  const regular = group(false);
  const peak = group(true);
  const extraGuests = Math.max(0, guests - property.base_capacity);
  const extraFee = extraGuests * nights.length * property.extra_guest_fee;
  const accommodation = regular.amount + peak.amount + extraFee;
  const discount = voucher ? Math.min(Math.floor((accommodation * voucher.percent) / 100), voucher.max_discount) : 0;
  const stayTotal = accommodation - discount + property.cleaning_fee;
  const payNow = Math.ceil((stayTotal * UPFRONT_PERCENT) / 100_000) * 1000;
  const grandTotal = stayTotal + property.damage_deposit;

  return {
    nights_count: nights.length,
    nights,
    regular,
    peak,
    extra_guests: extraGuests,
    extra_guests_fee: extraFee,
    cleaning_fee: property.cleaning_fee,
    voucher: voucher?.code ?? null,
    discount,
    stay_total: stayTotal,
    damage_deposit: property.damage_deposit,
    grand_total: grandTotal,
    pay_now: payNow,
    pay_at_check_in: grandTotal - payNow,
  };
}
