import { createStore } from "@hls-downloader/core/lib/store/configure-store";
import { sidecarSubtitlesSlice } from "@hls-downloader/core/lib/store/slices";
import {
  isLikelySubtitleSegment,
  isWebVttResponse,
} from "@hls-downloader/core/lib/use-cases";
import { webRequest, tabs } from "webextension-polyfill";
import { isBlocked } from "../blocklist";

// Records WebVTT caption files that pages load outside HLS, so they can be
// embedded like HLS subtitles.
export function addSubtitleListener(store: ReturnType<typeof createStore>) {
  webRequest.onCompleted.addListener(
    async (details) => {
      if (details.tabId < 0) return;
      if (details.initiator && isBlocked(details.initiator)) return;
      if (
        details.statusCode &&
        (details.statusCode < 200 || details.statusCode >= 300)
      ) {
        return;
      }
      const contentType =
        details.responseHeaders
          ?.find((h) => h.name.toLowerCase() === "content-type")
          ?.value?.toLowerCase() ?? "";
      if (!isWebVttResponse(details.url, contentType)) return;
      if (isLikelySubtitleSegment(details.url)) return;

      const tab = await tabs.get(details.tabId).catch(() => null);
      if (!tab?.url) return;
      store.dispatch(
        sidecarSubtitlesSlice.actions.capture({
          tabId: details.tabId,
          pageUrl: tab.url,
          uri: details.url,
        }),
      );
    },
    {
      // <track> elements load as "media" or "other" depending on the browser.
      types: ["xmlhttprequest", "media", "other"],
      urls: ["http://*/*", "https://*/*"],
    },
    ["responseHeaders"],
  );
}
