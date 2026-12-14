import { en, type Messages } from "~/i18n/en";
import { ru } from "~/i18n/ru";

export type Locale = "en" | "ru";

const MESSAGES: Record<Locale, Messages> = { en, ru };

/** The first language the visitor prefers that the landing has; English
 *  when none. Browsers send their languages, which follow the system's
 *  unless the person changed them, most preferred first. */
export function pickLocale(languages: readonly string[]): Locale {
  for (const tag of languages) {
    const base = tag.trim().toLowerCase().split("-")[0];
    if (base === "ru") return "ru";
    if (base === "en") return "en";
  }
  return "en";
}

/** "ru-RU,ru;q=0.9,en;q=0.8" → ["ru-RU", "ru", "en"], in the sent order */
export function acceptLanguages(header: string | undefined): string[] {
  return (header ?? "")
    .split(",")
    .map(part => part.split(";")[0]!.trim())
    .filter(Boolean);
}

/**
 * The page's language: picked once on the server from the request's
 * Accept-Language (so the first paint is already in it) and carried to the
 * browser with the page. `?lang=ru` or `?lang=en` overrides it, for a check.
 */
export function useLocale() {
  return useState<Locale>("locale", () => {
    const asked = useRoute().query.lang;
    if (asked === "ru" || asked === "en") return asked;
    if (import.meta.server) {
      return pickLocale(acceptLanguages(useRequestHeaders(["accept-language"])["accept-language"]));
    }
    return pickLocale(navigator.languages ?? [navigator.language]);
  });
}

/** The words in the page's language: `t.value.views.title` in a script,
 *  `t.views.title` in a template */
export function useT() {
  const locale = useLocale();
  return computed(() => MESSAGES[locale.value]);
}

/** Fills {name} in a string */
export function fmt(text: string, params: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ""));
}

/** "51.4 KB" as the language writes it: "51,4 КБ" */
export function fmtSize(size: string, locale: Locale): string {
  if (locale !== "ru") return size;
  return size.replace(".", ",").replace(/\bKB\b/, "КБ").replace(/\bB\b/, "Б");
}
