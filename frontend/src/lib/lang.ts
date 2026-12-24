/**
 * The page is in English by default, with Persian as an option.
 *
 * The server always renders English. In the browser, `?lang=fa` or the visitor's earlier
 * choice switches the page to Persian before anything is shown.
 */
export type Lang = "en" | "fa";

const STORAGE_KEY = "villa-lang";
let current: Lang = "en";

export const getLang = (): Lang => current;
export const setLang = (lang: Lang): void => {
  current = lang;
};

/** For each language: every text that was asked for, by its form in the other language. */
const translations: Record<Lang, Map<string, string>> = { en: new Map(), fa: new Map() };
const ENOUGH = 6000;

/** The text for the current language. Call it while rendering, not when a module loads. */
export const T = (en: string, fa: string): string => {
  const [mine, other] = current === "fa" ? [fa, en] : [en, fa];
  const known = translations[current];
  if (other && known.size < ENOUGH) known.set(other, mine);
  return mine;
};

/** Texts that were made earlier, such as messages in the request log, in the current language. */
export function retell<V>(value: V): V {
  if (typeof value === "string") return (translations[current].get(value) ?? value) as V;
  if (Array.isArray(value)) return value.map(retell) as V;
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, retell(item)])) as V;
}

/**
 * Runs in <head>, so the direction is right from the first paint. A Persian visitor sees
 * the page only after it has been rendered in Persian (see components/language-root.tsx).
 */
export const HEAD_SCRIPT = `(function(){var l="en",d=document.documentElement;try{l=localStorage.getItem("${STORAGE_KEY}")||l}catch(e){}var q=new URLSearchParams(location.search).get("lang");if(q==="fa"||q==="en")l=q;if(l==="fa"){d.lang="fa";d.dir="rtl";d.classList.add("lang-wait")}var t;try{t=localStorage.getItem("villa-theme")}catch(e){}d.dataset.theme=t==="dark"?"dark":"light"})()`;

/** What the head script decided. */
export const pageLang = (): Lang => (document.documentElement.lang === "fa" ? "fa" : "en");

const listeners = new Set<() => void>();
export const onLang = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Shows the page in another language. Nothing is reloaded, so dates, forms, and bookings stay. */
export function showLang(next: Lang): void {
  if (next === pageLang()) return;
  document.documentElement.lang = next;
  document.documentElement.dir = next === "fa" ? "rtl" : "ltr";
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Storage is blocked; the address below still carries the choice.
  }
  const url = new URL(window.location.href);
  url.searchParams.set("lang", next);
  window.history.replaceState(window.history.state, "", url);
  listeners.forEach((listener) => listener());
}
