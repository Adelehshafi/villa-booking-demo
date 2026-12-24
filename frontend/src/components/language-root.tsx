"use client";

import { createContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { onLang, pageLang, setLang, type Lang } from "@/lib/lang";
import { pageMeta } from "@/lib/seo";

/** Whoever reads it renders again when the language changes. */
export const LangContext = createContext<Lang>("en");

/**
 * Hydrates in English, like the server's HTML, and then renders once more in Persian if the
 * visitor chose it. A later change of language keeps the whole state of the page.
 */
export function LanguageRoot({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore<Lang>(onLang, pageLang, () => "en");
  setLang(lang);

  useEffect(() => {
    // The first pass is always English; it must not uncover a page that is about to be Persian.
    if (lang !== pageLang()) return;
    document.title = pageMeta().title;
    document.documentElement.classList.remove("lang-wait");
  }, [lang]);

  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}
