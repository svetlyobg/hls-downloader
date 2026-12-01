// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { Provider } from "react-redux";
import { afterEach, describe, expect, it, vi } from "vitest";
import { configureStore, type Middleware } from "@reduxjs/toolkit";
import type { Level } from "@hls-downloader/core/lib/entities";
import { rootReducer } from "@hls-downloader/core/lib/store/root-reducer";
import {
  configSlice,
  levelInspectionsSlice,
  levelsSlice,
  playlistPreferencesSlice,
} from "@hls-downloader/core/lib/store/slices";
import { RouterContext } from "../Navbar/RouterContext";
import PlaylistModule from "./PlaylistModule";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Array<{ root: Root; container: HTMLDivElement }> = [];

afterEach(() => {
  for (const { root, container } of roots.splice(0)) {
    act(() => root.unmount());
    container.remove();
  }
});

const track = (id: string, properties: Partial<Level>): Level => ({
  type: "stream",
  id,
  playlistID: "p",
  uri: `https://example.com/${id}.m3u8`,
  ...properties,
});

function renderAndDownload(savedSubtitle?: string) {
  const actions: any[] = [];
  const record: Middleware = () => (next) => (action) => {
    actions.push(action);
    return next(action);
  };
  const store = configureStore({
    middleware: (getDefault) => getDefault().concat(record),
    reducer: rootReducer,
    preloadedState: {
      playlists: {
        playlists: {
          p: {
            id: "p",
            uri: "https://example.com/p.m3u8",
            createdAt: 1,
          },
        },
        playlistsStatus: { p: { status: "ready" } },
      },
    } as any,
  });
  store.dispatch(
    configSlice.actions.setPreferredVideoHeight({ preferredVideoHeight: 1080 }),
  );
  store.dispatch(
    configSlice.actions.setPreferredSubtitleLanguage({
      preferredSubtitleLanguage: "eng",
    }),
  );
  if (savedSubtitle !== undefined) {
    store.dispatch(
      playlistPreferencesSlice.actions.setSubtitleSelection({
        playlistID: "p",
        levelID: savedSubtitle,
      }),
    );
  }
  store.dispatch(
    levelsSlice.actions.add({
      levels: [
        track("2160", { height: 2160, bitrate: 8e6 }),
        track("1080", { height: 1080, bitrate: 4e6 }),
        track("subs-en", { type: "subtitle", language: "en-US" }),
      ],
    }),
  );
  // Both tracks are already inspected, so the download button is enabled.
  for (const levelId of ["2160", "1080"]) {
    store.dispatch(
      levelInspectionsSlice.actions.inspectSuccess({
        inspection: {
          levelId,
          playlistId: "p",
          method: null,
          keyUris: [],
          iv: null,
          supported: true,
        },
      }),
    );
  }

  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push({ root, container });
  act(() => {
    root.render(
      <Provider store={store}>
        <RouterContext.Provider value={{ tab: "", setTab: () => {} } as any}>
          <PlaylistModule id="p" />
        </RouterContext.Provider>
      </Provider>,
    );
  });
  const button = Array.from(container.querySelectorAll("button")).find((item) =>
    item.textContent?.includes("Start download"),
  )!;
  act(() => {
    button.click();
  });

  return {
    container,
    store,
    downloads: actions.filter(levelsSlice.actions.download.match),
    saved: (store.getState() as any).playlistPreferences.subtitleSelections.p,
  };
}

describe("PlaylistModule preferences", () => {
  it("downloads the preferred quality and subtitles without saving them", () => {
    const { downloads, saved } = renderAndDownload();
    expect(downloads.map((action) => action.payload)).toEqual([
      {
        levelID: "1080",
        audioLevelID: undefined,
        subtitleLevelID: "subs-en",
      },
    ]);
    expect(saved).toBeUndefined();
  });

  it("copies a command for the selected tracks with the chosen tool", () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const { container, store } = renderAndDownload();
    const copy = () =>
      act(() => {
        (
          container.querySelector(
            'button[aria-label="Copy download command"], button[aria-label="Download command copied"]',
          ) as HTMLButtonElement
        ).click();
      });

    copy();
    expect(writeText).toHaveBeenLastCalledWith(
      expect.stringMatching(
        /^yt-dlp -f 'bv\*\[height<=1080\]\+ba\/.*--sub-langs 'en-US' --embed-subs --merge-output-format mkv .*'https:\/\/example\.com\/p\.m3u8'$/,
      ),
    );

    const tool = container.querySelector(
      'select[aria-label="Command tool"]',
    ) as HTMLSelectElement;
    act(() => {
      tool.value = "ffmpeg";
      tool.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect((store.getState() as any).config.commandTool).toBe("ffmpeg");
    copy();
    expect(writeText).toHaveBeenLastCalledWith(
      "ffmpeg -i 'https://example.com/1080.m3u8'" +
        " -i 'https://example.com/subs-en.m3u8'" +
        " -map 0:v? -map 0:a? -c copy -map 1:s:0 -c:s srt" +
        " -metadata:s:s:0 language=en 'p.mkv'",
    );
  });

  it("keeps subtitles off when they were turned off for the playlist", () => {
    const { downloads } = renderAndDownload("");
    expect(downloads[0]?.payload.subtitleLevelID).toBeUndefined();
  });
});
