import { villa as content } from "./content";
import { T } from "./lang";
import type { Property } from "./types";

/** Shared by the Next.js page and the standalone build. */
export function pageMeta() {
  return { title: `${content().title} | ${T("Vacation Rental Demo", "نمونهٔ اجارهٔ روزانه")}`, description: content().summary };
}

/** No rating here on purpose: the one on the page is sample text, and Google treats made-up ratings as spam. */
export function structuredData(villa: Property, url: string) {
  return {
    "@context": "https://schema.org",
    "@type": "VacationRental",
    identifier: villa.code,
    name: villa.title,
    description: content().summary,
    url,
    image: [`${url}og.jpg`],
    checkinTime: "14:00",
    checkoutTime: "12:00",
    address: { "@type": "PostalAddress", addressCountry: "IR", addressRegion: "Gilan", addressLocality: villa.city },
    containsPlace: {
      "@type": "Accommodation",
      additionalType: "EntirePlace",
      numberOfBedrooms: 3,
      numberOfBathroomsTotal: 3,
      occupancy: { "@type": "QuantitativeValue", maxValue: villa.base_capacity + villa.max_extra_guests },
    },
  };
}
