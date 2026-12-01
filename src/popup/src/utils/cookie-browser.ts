import type { CookieBrowser } from "@hls-downloader/core/lib/entities";
import { detectCookieBrowser } from "@hls-downloader/core/lib/use-cases/build-download-command";

const LABELS: Record<CookieBrowser, string> = {
  firefox: "Firefox",
  chrome: "Chrome",
  edge: "Edge",
  brave: "Brave",
  opera: "Opera",
  vivaldi: "Vivaldi",
};

// Brave reports a Chrome user agent and only exposes itself through this flag.
export function currentCookieBrowser(): CookieBrowser {
  const nav = globalThis.navigator as
    (Navigator & { brave?: unknown }) | undefined;
  return detectCookieBrowser(nav?.userAgent ?? "", Boolean(nav?.brave));
}

export function cookieBrowserLabel(browser: CookieBrowser): string {
  return LABELS[browser];
}
