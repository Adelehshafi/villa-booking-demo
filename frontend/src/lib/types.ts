import type { IsoDate } from "./dates";

export type NightKind = "base" | "weekend" | "holiday" | "custom";
export type NightStatus = "available" | "booked" | "blocked";

export type CalendarNight = {
  date: IsoDate;
  price: number;
  kind: NightKind;
  label: string | null;
  status: NightStatus;
};

export type PropertyRates = {
  base_capacity: number;
  max_extra_guests: number;
  base_price: number;
  weekend_price: number;
  extra_guest_fee: number;
  cleaning_fee: number;
  damage_deposit: number;
};

export type Property = PropertyRates & { code: string; title: string; city: string };

export type Voucher = { code: string; percent: number; max_discount: number };

type Group = { count: number; amount: number };

export type Quote = {
  nights_count: number;
  nights: { date: IsoDate; price: number; kind: NightKind }[];
  regular: Group;
  peak: Group;
  extra_guests: number;
  extra_guests_fee: number;
  cleaning_fee: number;
  voucher: string | null;
  discount: number;
  stay_total: number;
  damage_deposit: number;
  grand_total: number;
  pay_now: number;
  pay_at_check_in: number;
};

export type StayInput = {
  property_code: string;
  check_in: IsoDate;
  check_out: IsoDate;
  adults: number;
  children: number;
  voucher: string | null;
};

export type ReserveInput = StayInput & { guest_name: string; guest_phone: string; expected_total: number };

export type Booking = {
  code: string;
  status: "held" | "confirmed" | "expired";
  check_in: IsoDate;
  check_out: IsoDate;
  adults: number;
  children: number;
  quote: Quote;
  expires_at: string | null;
};
