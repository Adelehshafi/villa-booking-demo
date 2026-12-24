import { villa as content } from "./content";
import { T } from "./lang";
import type { Property } from "./types";

/** Shared by the Next.js page and the standalone build. */
export function pageMeta() {
  return { title: `${content().title} | ${T("Vacation Rental Demo", "نمونهٔ اجارهٔ روزانه")}`, description: content().summary };
}

/** No rating here or on the page: a demo has no guests who could have given one. */
export function structuredData(villa: Property, url: string) {
  return {
    "@context": "https://schema.org",
    "@type": "VacationRental",
    identifier: villa.code,
    name: content().title,
    description: content().summary,
    url,
    image: [`${url}og.jpg`],
    checkinTime: "14:00",
    checkoutTime: "12:00",
    address: { "@type": "PostalAddress", addressCountry: "US", addressRegion: "CA", addressLocality: "Carmel" },
    containsPlace: {
      "@type": "Accommodation",
      additionalType: "EntirePlace",
      numberOfBedrooms: 3,
      numberOfBathroomsTotal: 3,
      occupancy: { "@type": "QuantitativeValue", maxValue: villa.base_capacity + villa.max_extra_guests },
    },
  };
}
