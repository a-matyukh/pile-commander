import { en, type Messages } from "~/i18n/en";
import { ru } from "~/i18n/ru";
import { es } from "~/i18n/es";
import { de } from "~/i18n/de";
import { fr } from "~/i18n/fr";
import { it } from "~/i18n/it";
import { pt } from "~/i18n/pt";
import { ja } from "~/i18n/ja";
import { zh } from "~/i18n/zh";

export type Locale = "en" | "ru" | "es" | "de" | "fr" | "it" | "pt" | "ja" | "zh";

/** The languages the landing has, English first: the default */
export const LOCALES: readonly Locale[] = ["en", "ru", "es", "de", "fr", "it", "pt", "ja", "zh"];

const MESSAGES: Record<Locale, Messages> = { en, ru, es, de, fr, it, pt, ja, zh };

/** How each language writes dates and numbers */
export const BCP47: Record<Locale, string> = { en: "en-GB", ru: "ru-RU", es: "es", de: "de-DE", fr: "fr-FR", it: "it-IT", pt: "pt-BR", ja: "ja-JP", zh: "zh-CN" };

/** The first language the visitor prefers that the landing has; English
 *  when none. Browsers send their languages, which follow the system's
 *  unless the person changed them, most preferred first. */
export function pickLocale(languages: readonly string[]): Locale {
  for (const tag of languages) {
    const base = tag.trim().toLowerCase().split("-")[0];
    if ((LOCALES as readonly string[]).includes(base!)) return base as Locale;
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
 * browser with the page. `?lang=` with a code from LOCALES overrides it,
 * for a check.
 */
export function useLocale() {
  return useState<Locale>("locale", () => {
    const asked = useRoute().query.lang;
    if (typeof asked === "string" && (LOCALES as readonly string[]).includes(asked)) return asked as Locale;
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

/** "51.4 KB" as the language writes it: "51,4 КБ" in Russian, "51,4 Ko" in
 *  French, "51,4 KB" in Spanish and German, "51.4 KB" in Japanese and Chinese */
export function fmtSize(size: string, locale: Locale): string {
  if (locale === "en" || locale === "ja" || locale === "zh") return size;
  const comma = size.replace(".", ",");
  if (locale === "fr") return comma.replace(/\bKB\b/, "Ko").replace(/\bB\b/, "o");
  if (locale !== "ru") return comma;
  return comma.replace(/\bKB\b/, "КБ").replace(/\bB\b/, "Б");
}
