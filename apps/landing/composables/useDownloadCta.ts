/**
 * The main action by the visitor's OS: "Download for macOS" and the like on a
 * computer; a phone cannot run the desktop app, so its pages lead with the
 * web demo instead (see `os === "mobile"` in the templates).
 * `localized`: in the page's language (the home page and its footer's
 * pages); the alternative landings (/alt, /alt2, /old) stay in English.
 */
export function useDownloadCta(options: { localized?: boolean } = {}) {
  const { os } = useVisitorPlatform();
  const t = useT();

  const names: Record<string, string> = { mac: "macOS", windows: "Windows", linux: "Linux" };
  const downloadLabel = computed(() => {
    const name = names[os.value];
    if (!options.localized) return name ? `Download for ${name}` : "Download desktop app";
    return name ? fmt(t.value.download.forOs, { os: name }) : t.value.download.desktopApp;
  });

  return { os, downloadLabel };
}
