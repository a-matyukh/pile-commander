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

/** The defaults as a Russian sentence needs them: "зарегистрированная в
 *  штате Вайоминг, США", "регулируются правом штата Вайоминг, США". A value
 *  set by env is shown as it is */
const DEFAULTS_RU: Partial<Record<keyof typeof DEFAULTS, string>> = {
  operatorLocation: "штате Вайоминг, США",
  governingLaw: "штата Вайоминг, США",
};

function text(value: unknown, fallback: string) {
  return String(value ?? "").trim() || fallback;
}

export function useSiteLegal() {
  const config = useRuntimeConfig();
  const ru = useLocale().value === "ru";
  const local = (key: "operatorLocation" | "governingLaw") => {
    const value = text(config.public[key], DEFAULTS[key]);
    return ru && value === DEFAULTS[key] ? DEFAULTS_RU[key]! : value;
  };
  return {
    operatorName: text(config.public.operatorName, DEFAULTS.operatorName),
    operatorLocation: local("operatorLocation"),
    governingLaw: local("governingLaw"),
    abuseEmail: String(config.public.abuseEmail),
  };
}
