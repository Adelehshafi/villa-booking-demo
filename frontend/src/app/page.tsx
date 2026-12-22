import type { Metadata } from "next";
import { NextVilla } from "@/components/next-villa";
import { VILLA } from "@/lib/content";
import { pageMeta, structuredData } from "@/lib/seo";
import { getVilla } from "@/lib/server/villa";

const SITE_URL = new URL("/", process.env.SITE_URL ?? "http://localhost:3000").href;

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = pageMeta(await getVilla(VILLA.code));
  return {
    title,
    description,
    alternates: { canonical: "/" },
    openGraph: { title, description, url: "/", locale: "fa_IR", type: "website", images: [{ url: "/og.jpg", width: 1200, height: 630 }] },
  };
}

export default async function Page() {
  const villa = await getVilla(VILLA.code);
  return (
    <>
      <script
        type="application/ld+json"
        // "<" is escaped so that no value can close the script element.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData(villa, SITE_URL)).replace(/</g, "\\u003c") }}
      />
      <NextVilla live={Boolean(process.env.API_URL)} />
    </>
  );
}
