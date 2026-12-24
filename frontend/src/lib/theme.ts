/** Light or dark. The script in <head> has set the first one before anything is shown. */
const listeners = new Set<() => void>();

export const isDark = (): boolean => document.documentElement.dataset.theme === "dark";

export const onTheme = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function toggleTheme(): void {
  const next = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("villa-theme", next);
  } catch {
    // Storage is blocked; the choice lasts until the page closes.
  }
  listeners.forEach((listener) => listener());
}
