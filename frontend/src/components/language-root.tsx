"use client";

import { Fragment, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { pageLang, setLang, type Lang } from "@/lib/lang";
import { pageMeta } from "@/lib/seo";

const never = () => () => {};

/**
 * Hydrates in English, like the server's HTML, and then renders once more in Persian if the
 * visitor chose it. The key gives that second render a fresh start.
 */
export function LanguageRoot({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore<Lang>(never, pageLang, () => "en");
  setLang(lang);

  useEffect(() => {
    if (lang === "en") return;
    document.title = pageMeta().title;
    document.documentElement.classList.remove("lang-wait");
  }, [lang]);

  return <Fragment key={lang}>{children}</Fragment>;
}
