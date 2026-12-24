import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { HEAD_SCRIPT } from "@/lib/lang";
import "./globals.css";

const vazirmatn = localFont({ src: "../fonts/Vazirmatn.woff2", weight: "100 900", variable: "--font-vazirmatn", display: "swap" });
const jakarta = localFont({ src: "../fonts/PlusJakartaSans.woff2", weight: "200 800", variable: "--font-jakarta", display: "swap" });
const jetbrains = localFont({ src: "../fonts/JetBrainsMono.woff2", weight: "100 800", variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  // The villa is made up, so the demo stays out of search results unless told otherwise.
  robots: process.env.INDEXABLE === "true" ? undefined : { index: false, follow: true },
};

export const viewport: Viewport = { themeColor: "#1b5a4e", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The head script may switch the language before React starts, so these attributes can differ.
    <html lang="en" dir="ltr" className={`${vazirmatn.variable} ${jakarta.variable} ${jetbrains.variable}`} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: HEAD_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
