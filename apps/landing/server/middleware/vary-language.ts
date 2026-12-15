// Pages are in the visitor's language (composables/useLocale.ts, from
// Accept-Language), so a cache must not hand one visitor's page to another.
export default defineEventHandler((event) => {
  appendResponseHeader(event, "Vary", "Accept-Language");
});
