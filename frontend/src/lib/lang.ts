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

/** The text for the current language. Call it while rendering, not when a module loads. */
export const T = (en: string, fa: string): string => (current === "fa" ? fa : en);

/**
 * Runs in <head>, so the direction is right from the first paint. A Persian visitor sees
 * the page only after it has been rendered in Persian (see components/language-root.tsx).
 */
export const HEAD_SCRIPT = `(function(){var l="en",d=document.documentElement;try{l=localStorage.getItem("${STORAGE_KEY}")||l}catch(e){}var q=new URLSearchParams(location.search).get("lang");if(q==="fa"||q==="en")l=q;if(l==="fa"){d.lang="fa";d.dir="rtl";d.classList.add("lang-wait")}})()`;

/** What the head script decided. */
export const pageLang = (): Lang => (document.documentElement.lang === "fa" ? "fa" : "en");

/** Remembers the other language and opens the page in it. */
export function switchLang(): void {
  const next = T("fa", "en");
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Storage is blocked; the address below still carries the choice.
  }
  const url = new URL(window.location.href);
  url.searchParams.set("lang", next);
  window.location.replace(url);
}
