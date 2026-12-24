/**
 * Builds ../index.html: the same React components as the Next.js app, rendered to
 * HTML and bundled with their CSS, font and photos into one file for static hosting.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
const url = process.env.SITE_URL ?? "https://adelehshafi.github.io/villa-booking-demo/";
const work = mkdtempSync(join(tmpdir(), "villa-"));

try {
  const css = join(work, "page.css");
  execFileSync(process.execPath, ["node_modules/@tailwindcss/cli/dist/index.mjs", "-i", "src/app/globals.css", "-o", css, "--minify"], { cwd: root, stdio: "pipe" });

  const common = { bundle: true, minify: true, jsx: "automatic", alias: { "@": join(root, "src") }, define: { "process.env.NODE_ENV": '"production"' }, absWorkingDir: root, legalComments: "none" };
  const server = join(work, "server.mjs");
  const [client] = await Promise.all([
    build({ ...common, entryPoints: ["standalone/client.tsx"], write: false, format: "iife", target: ["chrome116", "safari17.4", "firefox124"] }),
    build({
      ...common,
      entryPoints: ["standalone/server.tsx"],
      outfile: server,
      platform: "node",
      format: "esm",
      banner: { js: 'import{createRequire}from"node:module";const require=createRequire(import.meta.url);' },
    }),
  ]);

  const { render, meta, headScript, files } = await import(pathToFileURL(server).href);
  const base64 = (path) => readFileSync(join(root, path)).toString("base64");
  const icon = Buffer.from(readFileSync(join(root, "src/app/icon.svg"))).toString("base64");

  const summary = "Portfolio demo of a booking app with a live calendar, prices, and failure tests. The three-bedroom pool villa in Carmel cannot be rented.";
  const html = `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<script>${headScript}</script>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${meta.title}</title>
<meta name="description" content="${summary}">
<!-- This demo is meant to be found. To hide it from search engines, change the next line to content="noindex, nofollow". -->
<meta name="robots" content="index, follow">
<meta name="theme-color" content="#1b5a4e">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="${meta.title}">
<meta property="og:description" content="${summary}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${url}og.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:image/svg+xml;base64,${icon}">
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "WebPage", name: "Villa Booking Demo", description: "Portfolio demo of a booking app. This villa cannot be rented.", url, inLanguage: ["en", "fa"], about: { "@type": "SoftwareApplication", name: "Villa Booking Demo", applicationCategory: "TravelApplication", operatingSystem: "Web browser" } })}</script>
<style>@font-face{font-family:Vazirmatn;font-weight:100 900;font-display:swap;src:url(data:font/woff2;base64,${base64("src/fonts/Vazirmatn.woff2")}) format("woff2")}
@font-face{font-family:"Plus Jakarta Sans";font-weight:200 800;font-display:swap;src:url(data:font/woff2;base64,${base64("src/fonts/PlusJakartaSans.woff2")}) format("woff2")}
@font-face{font-family:"JetBrains Mono";font-weight:100 800;font-display:swap;src:url(data:font/woff2;base64,${base64("src/fonts/JetBrainsMono.woff2")}) format("woff2")}</style>
<style>${readFileSync(css, "utf8")}</style>
</head>
<body>
<div id="root">${render()}</div>
<noscript><p style="padding:1rem;text-align:center">Turn on JavaScript in your browser to choose dates and book.</p></noscript>
${files.map((file) => `<script type="text/plain" id="photo-${file}">${base64(`public/photos/${file}`)}</script>`).join("\n")}
<script>${client.outputFiles[0].text}</script>
</body>
</html>
`;
  writeFileSync(join(root, "../index.html"), html);
  console.log(`index.html: ${Math.round(Buffer.byteLength(html) / 1024)} KB`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
