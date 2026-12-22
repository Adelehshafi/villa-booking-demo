import type { MetadataRoute } from "next";

/** Crawling stays open even for the demo: a crawler must read the page to see its noindex tag. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: new URL("/sitemap.xml", process.env.SITE_URL ?? "http://localhost:3000").href,
  };
}
