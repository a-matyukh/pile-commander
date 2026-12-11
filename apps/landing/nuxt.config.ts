import { fileURLToPath } from "node:url";

// launch-editor (Vite overlay and Nuxt DevTools) passes file, line, and
// column as separate args when LAUNCH_EDITOR is set. Same contract as
// apps/client/scripts/cursor-goto.sh.
process.env.LAUNCH_EDITOR = fileURLToPath(
  new URL("./scripts/cursor-goto.sh", import.meta.url),
);

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2024-11-01",
  devtools: { enabled: true },
  ssr: true,
  // Vercel Web Analytics: cookieless page views, described on /privacy.
  // Counts nothing until Analytics is enabled for the project on Vercel; in
  // local dev it loads a debug script that only logs to the console.
  modules: ["@nuxt/ui", "@vercel/analytics/nuxt"],
  css: ["~/assets/css/main.css"],
  ui: {
    fonts: false,
  },
  colorMode: {
    preference: "light",
    fallback: "light",
    storage: "cookie",
  },
  runtimeConfig: {
    // Server only. Optional token for the GitHub API behind /download; the
    // anonymous limit is enough with the 10-minute cache.
    // Overridden by NUXT_GITHUB_TOKEN
    githubToken: "",
    public: {
      // Overridden by NUXT_PUBLIC_CLIENT_URL
      clientUrl: "http://localhost:5173",
      // Overridden by NUXT_PUBLIC_BACKEND_URL
      backendUrl: "http://localhost:3000",
      // GitHub Releases page for the desktop installers: /download reads the
      // latest release of this repo and links here for the other files.
      // Overridden by NUXT_PUBLIC_DESKTOP_APP_URL.
      desktopAppUrl:
        "https://github.com/a-matyukh/pile-commander/releases/latest",
      // Overridden by NUXT_PUBLIC_ABUSE_EMAIL
      abuseEmail: "support@kmcn-lab.com",
      // Who operates the service, for /terms and /privacy: the company
      // (composables/useSiteLegal.ts holds the same defaults).
      // Overridden by NUXT_PUBLIC_OPERATOR_NAME
      operatorName: "KMCN Lab LLC",
      // Overridden by NUXT_PUBLIC_OPERATOR_LOCATION
      operatorLocation: "Wyoming, United States",
      // Overridden by NUXT_PUBLIC_GOVERNING_LAW
      governingLaw: "the State of Wyoming, United States",
      // Search indexing. False sends noindex (meta + X-Robots-Tag).
      // Overridden by NUXT_PUBLIC_ALLOW_INDEXING — set true to allow indexing.
      allowIndexing: false,
    },
  },
  // /vision was the roadmap; its last direction, AI, now ships on the home page.
  // /feedback moved into the app.
  routeRules: {
    "/vision": { redirect: "/" },
    "/feedback": { redirect: "/" },
    // The landing was built at /final before it became the home page
    "/final": { redirect: "/" },
  },
  app: {
    head: {
      htmlAttrs: { lang: "en", "data-color-mode-forced": "light" },
      link: [{ rel: "icon", type: "image/png", href: "/app-icon.png" }],
    },
  },
});
