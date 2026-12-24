/** Checks what a crawler receives before any JavaScript runs. Usage: node seo-check.mjs <file-or-url>... */
import { readFile } from "node:fs/promises";

let failed = false;
for (const target of process.argv.slice(2)) {
  const html = target.startsWith("http") ? await (await fetch(target)).text() : await readFile(target, "utf8");
  const jsonLd = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)?.[1];
  const checks = {
    "English, left to right": /<html[^>]*lang="en"[^>]*dir="ltr"/.test(html),
    "one title about this villa": (html.match(/<title>[^<]*Carmel[^<]*<\/title>/g) ?? []).length === 1,
    "meta description": /<meta name="description" content="[^"]{50,170}"/.test(html),
    "canonical link": /<link rel="canonical" href="https?:/.test(html),
    "one h1 with the villa name": /<h1[^>]*>[^<]*Carmel/.test(html) && html.match(/<h1/g).length === 1,
    "villa text in the HTML": html.includes("The living room opens onto the pool"),
    "valid structured data": jsonLd ? ["VacationRental", "WebPage"].includes(JSON.parse(jsonLd)["@type"]) : false,
    "every image has alt text": [...html.matchAll(/<img\b[^>]*>/g)].every(([tag]) => /alt="[^"]+"/.test(tag)),
  };
  console.log(target);
  for (const [name, ok] of Object.entries(checks)) {
    console.log(`  ${ok ? "pass" : "FAIL"}  ${name}`);
    failed ||= !ok;
  }
}
process.exit(failed ? 1 : 0);
