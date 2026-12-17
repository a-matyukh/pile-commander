/**
 * Who operates the service, for the legal pages: KMCN Lab LLC. Kept in one
 * place, so a change is an env change, not an edit across /terms, /privacy
 * and /support.
 *
 * An env var that is present but empty (a copied .env.example) would otherwise
 * override the default with "", leaving a blank where the operator should be —
 * so an empty value falls back to the company.
 */
const DEFAULTS = {
  operatorName: "KMCN Lab LLC",
  operatorLocation: "Wyoming, United States",
  governingLaw: "the State of Wyoming, United States",
};

/** The defaults as another language's sentence needs them: "зарегистрированная
 *  в штате Вайоминг, США", "se rigen por las leyes del Estado de Wyoming".
 *  A value set by env is shown as it is */
const DEFAULTS_LOCAL: Partial<Record<Locale, { operatorLocation: string; governingLaw: string }>> = {
  ru: { operatorLocation: "штате Вайоминг, США", governingLaw: "штата Вайоминг, США" },
  es: { operatorLocation: "Wyoming, Estados Unidos", governingLaw: "del Estado de Wyoming, Estados Unidos" },
  de: { operatorLocation: "Wyoming, USA", governingLaw: "des Bundesstaates Wyoming, USA" },
  zh: { operatorLocation: "美国怀俄明州", governingLaw: "美国怀俄明州" },
  ja: { operatorLocation: "米国ワイオミング州", governingLaw: "米国ワイオミング州" },
  pt: { operatorLocation: "Wyoming, Estados Unidos", governingLaw: "do Estado de Wyoming, Estados Unidos" },
  it: { operatorLocation: "Wyoming, Stati Uniti", governingLaw: "dello Stato del Wyoming, Stati Uniti" },
  fr: { operatorLocation: "l’État du Wyoming, États-Unis", governingLaw: "de l’État du Wyoming, États-Unis" },
};

function text(value: unknown, fallback: string) {
  return String(value ?? "").trim() || fallback;
}

export function useSiteLegal() {
  const config = useRuntimeConfig();
  const words = DEFAULTS_LOCAL[useLocale().value];
  const local = (key: "operatorLocation" | "governingLaw") => {
    const value = text(config.public[key], DEFAULTS[key]);
    return words && value === DEFAULTS[key] ? words[key] : value;
  };
  return {
    operatorName: text(config.public.operatorName, DEFAULTS.operatorName),
    operatorLocation: local("operatorLocation"),
    governingLaw: local("governingLaw"),
    abuseEmail: String(config.public.abuseEmail),
  };
}
