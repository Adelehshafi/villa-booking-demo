import type { Property } from "./types";

/** Same values as backend/database/seeders/DatabaseSeeder.php. */
export const SAMPLE_PROPERTY: Property = {
  code: "VB-804",
  title: "ویلا مدرن استخردار چابکسر",
  city: "چابکسر",
  base_capacity: 6,
  max_extra_guests: 4,
  base_price: 4_800_000,
  weekend_price: 7_200_000,
  extra_guest_fee: 450_000,
  cleaning_fee: 600_000,
  damage_deposit: 3_000_000,
};
