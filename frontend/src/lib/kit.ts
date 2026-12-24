import type { ScenarioName } from "./use-booking";
import { createKit, type Command, type Kit } from "./demo-kit.js";
import { getLang, showLang, T } from "./lang";
import { isDark, toggleTheme } from "./theme";

export type InspectorTab = "trace" | "live" | "bugs" | "audit";

export const inspectorTabs = (): { id: InspectorTab; label: string }[] => [
  { id: "trace", label: T("Live API trace", "ردیابی زندهٔ API") },
  { id: "live", label: T("Failure simulator", "شبیه‌ساز خطا") },
  { id: "bugs", label: T("Code diff", "مقایسهٔ کد") },
  { id: "audit", label: T("Live self-audit", "خودسنجی زنده") },
];

export const scenarios = (): { name: ScenarioName; status: string; title: string; text: string }[] => [
  { name: "race", status: "409", title: T("Simultaneous booking conflict", "تداخل رزرو هم‌زمان"), text: T("Another guest books the same dates just before you.", "مهمان دیگری درست قبل از شما همین تاریخ را می‌گیرد.") },
  { name: "validation", status: "422", title: T("Invalid dates", "تاریخ نامعتبر"), text: T("The check-out date is sent before the check-in date.", "تاریخ خروج قبل از تاریخ ورود فرستاده می‌شود.") },
  { name: "limit", status: "429", title: T("Too many requests", "درخواست بیش از حد"), text: T("The server asks for a pause. The booking button counts down and tries again.", "سرور فرصت می‌خواهد. دکمهٔ رزرو زمان را می‌شمارد و دوباره امتحان می‌کند.") },
  { name: "bot", status: "403", title: T("Bot blocked", "مسدود شدن ربات"), text: T("A script sends one fake booking after another.", "یک اسکریپت پشت سر هم رزرو جعلی می‌فرستد.") },
  { name: "csrf", status: "419", title: T("Expired token", "انقضای توکن"), text: T("The token expires midway and has to be refreshed silently.", "توکن وسط کار منقضی می‌شود و باید بی‌صدا تازه شود.") },
  { name: "session", status: "401", title: T("Host session ended", "پایان نشست میزبان"), text: T("The host must sign in again without losing the request.", "ورود دوباره لازم است، بدون از دست رفتن درخواست.") },
  { name: "price", status: "409", title: T("Price change during booking", "تغییر قیمت هنگام رزرو"), text: T("The host changes the price while you still see the old total.", "میزبان قیمت را عوض می‌کند و شما مبلغ قدیمی را دارید.") },
  { name: "lost", status: T("Lost", "قطع"), title: T("Lost server response", "گم شدن پاسخ سرور"), text: T("The booking is saved, but the response never arrives. It must not be saved twice.", "رزرو ثبت می‌شود ولی پاسخ نمی‌رسد؛ نباید دوبار ثبت شود.") },
];

/** The command palette lives outside React; the page puts its own actions here. */
type Desk = { inspect: (tab: InspectorTab) => void; run: ((name: ScenarioName) => void) | null; toggleHost: () => void };
let desk: Desk | null = null;
export const setDesk = (next: Desk): void => {
  desk = next;
};

const show = (id: string) => () => document.getElementById(id)?.scrollIntoView({ block: "center" });

function commands(): Command[] {
  const [go, view, fail, tools] = [T("Go to", "رفتن به"), T("Display", "نمایش"), T("Run a failure", "اجرای خطا"), T("Tools", "ابزارها")];
  return [
    { group: go, label: T("About the villa", "دربارهٔ ویلا"), run: show("about-title") },
    { group: go, label: T("Dates and calendar", "تقویم و تاریخ"), run: show("calendar") },
    { group: go, label: T("Amenities", "امکانات"), run: show("amenities-title") },
    { group: go, label: T("House rules", "قوانین خانه"), run: show("rules-title") },
    { group: go, label: T("Cancellation policies", "قوانین لغو رزرو"), run: show("cancel-title") },
    { group: view, label: T("Switch to Persian", "رفتن به انگلیسی"), keywords: "language english farsi fa en زبان", run: () => showLang(getLang() === "fa" ? "en" : "fa") },
    { group: view, label: isDark() ? T("Light mode", "حالت روشن") : T("Dark mode", "حالت تیره"), keywords: "theme dark light", run: toggleTheme },
    { group: view, label: T("Turn host mode on or off", "روشن یا خاموش کردن حالت میزبان"), run: () => desk?.toggleHost() },
    ...(desk?.run ? scenarios().map(({ name, status, title }) => ({ group: fail, label: title, hint: status, keywords: `error ${status}`, run: () => desk?.run?.(name) })) : []),
    ...inspectorTabs().map(({ id, label }) => ({ group: T("Inspector", "بازرس"), label, keywords: "inspector", run: () => desk?.inspect(id) })),
    { group: tools, label: T("One-minute tour", "تور یک‌دقیقه‌ای"), run: () => getKit().startTour() },
    { group: tools, label: T("Reset demo data", "برگرداندن دادهٔ نمونه"), run: () => window.location.reload() },
  ];
}

const tour = () => [
  { target: "#calendar", title: T("Choose dates and book", "تاریخ بگیرید و رزرو کنید"), text: T("Pick a check-in day and a check-out day. The price appears at once, and the server confirms it.", "روز ورود و خروج را بزنید. قیمت همان لحظه دیده می‌شود و سرور آن را تأیید می‌کند.") },
  { target: "#language", title: T("English in dollars, Persian in tomans", "انگلیسی با دلار، فارسی با تومان"), text: T("EN and FA change the language, calendar, currency, weekend, and sample villa. Your dates and form stay.", "دکمهٔ EN و FA زبان، تقویم، پول، آخر هفته و ویلای نمونه را عوض می‌کند. تاریخ و فرم شما می‌ماند.") },
  { target: "#host-mode", title: T("See the host’s side", "سمت میزبان را ببینید"), text: T("Close nights and change rates. After a test payment, guests can print a receipt or save it as a PDF.", "شب‌ها را ببندید و نرخ را عوض کنید. مهمان بعد از پرداخت آزمایشی رسید را چاپ یا PDF می‌کند.") },
  { target: "#inspector-button", title: T("Break it on purpose", "عمداً خرابش کنید"), text: T("The Inspector lists each request, runs failures such as 403, 409, 422, and 429, compares code, and checks this page live.", "بازرس هر درخواست را نشان می‌دهد، خطاهایی مثل ۴۰۳، ۴۰۹، ۴۲۲ و ۴۲۹ را اجرا می‌کند، کدها را مقایسه و همین صفحه را زنده بررسی می‌کند.") },
];

let kit: Kit | null = null;

/** Made in the browser when it is first needed, because the server renders this page too. */
export const getKit = (): Kit =>
  (kit ??= createKit({
    name: "Shoreline", storagePrefix: "villa-", T, isFa: () => getLang() === "fa", layer: 60, tour, commands,
    robotsNote: () => T("Search engines may list this page. That is on purpose, because it is a public portfolio demo.", "نمایش در نتیجهٔ جست‌وجو عمدی است، چون این صفحه نمونه‌کار عمومی است."),
  }));
