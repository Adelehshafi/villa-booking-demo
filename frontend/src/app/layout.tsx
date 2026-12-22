import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const vazirmatn = localFont({ src: "../fonts/Vazirmatn.woff2", weight: "100 900", variable: "--font-vazirmatn", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  // The villa is made up, so the demo stays out of search results unless told otherwise.
  robots: process.env.INDEXABLE === "true" ? undefined : { index: false, follow: true },
};

export const viewport: Viewport = { themeColor: "#1b5a4e", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable} data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
