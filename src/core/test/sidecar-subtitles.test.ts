import { describe, expect, it } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import { createEpicMiddleware } from "redux-observable";
import { Level, Playlist } from "../src/entities";
import { attachSidecarSubtitlesEpic } from "../src/controllers/attach-sidecar-subtitles-epic";
import { rootReducer } from "../src/store/root-reducer";
import {
  levelsSlice,
  playlistsSlice,
  sidecarSubtitlesSlice,
} from "../src/store/slices";
import {
  createSidecarSubtitleLevel,
  guessSubtitleLanguage,
  isLikelySubtitleSegment,
  isSidecarSubtitleLevel,
  isWebVttResponse,
  MAX_SIDECAR_SUBTITLES_PER_PAGE,
} from "../src/use-cases/sidecar-subtitles";
import {
  sortPlaylistsMasterFirst,
  summarizePlaylist,
} from "../src/use-cases/summarize-playlist";
import { buildDownloadCommand } from "../src/use-cases/build-download-command";
import { selectSubtitleLevel } from "../src/use-cases/select-subtitle-level";

const PAGE = "https://site.example.com/watch/42";
const VTT = "https://cdn.example.com/captions/lesson_en-US.vtt?sig=abc";

describe("isWebVttResponse", () => {
  it.each([
    ["https://a.example/subs/en.vtt", "", true],
    ["https://a.example/subs/en.webvtt?x=1", "", true],
    ["https://a.example/captions?id=1", "text/vtt; charset=utf-8", true],
    ["https://a.example/video.m3u8", "application/vnd.apple.mpegurl", false],
    ["https://a.example/notes.txt", "text/plain", false],
    ["blob:https://a.example/123", "text/vtt", false],
  ])("%s (%s) → %s", (uri, type, expected) => {
    expect(isWebVttResponse(uri, type)).toBe(expected);
  });
});

describe("isLikelySubtitleSegment", () => {
  it.each([
    ["https://a.example/subs/seg-12.vtt", true],
    ["https://a.example/subs/fileSequence3.vtt", true],
    ["https://a.example/subs/en/00042.vtt", true],
    ["https://a.example/subs/subtitles_en_00001.vtt", true],
    ["https://a.example/subs/en.vtt", false],
    ["https://a.example/subs/lesson-1080.vtt", true],
    ["https://a.example/subs/intro_en-US.vtt", false],
  ])("%s → %s", (uri, expected) => {
    expect(isLikelySubtitleSegment(uri)).toBe(expected);
  });
});

describe("guessSubtitleLanguage", () => {
  it.each([
    ["https://a.example/subs/en.vtt", "en"],
    [VTT, "en-US"],
    ["https://a.example/subs/intro_eng.vtt", "eng"],
    ["https://a.example/subs/English.vtt", "en"],
    ["https://a.example/captions?lang=bg", "bg"],
    ["https://a.example/captions.vtt?locale=pt_BR", "pt-BR"],
    ["https://a.example/subs/captions.vtt", undefined],
  ])("%s → %s", (uri, expected) => {
    expect(guessSubtitleLanguage(uri)).toBe(expected);
  });

  it("matches the preferred subtitle language setting", () => {
    const level = createSidecarSubtitleLevel("p", VTT);
    expect(selectSubtitleLevel([level], undefined, "eng")?.id).toBe(level.id);
  });
});

function createTestStore() {
  const epicMiddleware = createEpicMiddleware<any, any, any, any>({
    dependencies: {},
  });
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false }).concat(epicMiddleware),
  });
  epicMiddleware.run(attachSidecarSubtitlesEpic as any);
  return store;
}

function addPlaylist(
  store: ReturnType<typeof createTestStore>,
  id: string,
  levels: Partial<Level>[],
) {
  store.dispatch(
    playlistsSlice.actions.addPlaylist({
      ...new Playlist(id, id, Date.now(), "Lesson", PAGE, 7),
    }),
  );
  store.dispatch(
    levelsSlice.actions.add({
      levels: levels.map((level, index) => ({
        type: "stream",
        id: `${id}-${index}`,
        playlistID: id,
        uri: `${id}/${index}.m3u8`,
        ...level,
      })) as Level[],
    }),
  );
}

const captureOnPage = (uri: string, tabId = 7, pageUrl = PAGE) =>
  sidecarSubtitlesSlice.actions.capture({ tabId, pageUrl, uri });

const subtitlesOf = (store: ReturnType<typeof createTestStore>, id: string) =>
  Object.values(store.getState().levels.levels).filter(
    (level) => level?.playlistID === id && level.type === "subtitle",
  ) as Level[];

describe("attachSidecarSubtitlesEpic", () => {
  it("adds a WebVTT file captured before the playlist", () => {
    const store = createTestStore();
    store.dispatch(captureOnPage(VTT));
    addPlaylist(store, "https://cdn.example.com/master.m3u8", [
      { height: 1080 },
    ]);

    const [subtitle] = subtitlesOf(
      store,
      "https://cdn.example.com/master.m3u8",
    );
    expect(subtitle).toMatchObject({
      type: "subtitle",
      uri: VTT,
      baseUri: VTT,
      language: "en-US",
      name: "lesson_en-US.vtt (separate file)",
    });
    expect(isSidecarSubtitleLevel(subtitle)).toBe(true);
  });

  it("adds a WebVTT file captured after the playlist, once", () => {
    const store = createTestStore();
    addPlaylist(store, "p", [{ height: 720 }]);
    store.dispatch(captureOnPage(VTT));
    store.dispatch(captureOnPage(VTT));
    expect(subtitlesOf(store, "p")).toHaveLength(1);
  });

  it("ignores files from another tab or page", () => {
    const store = createTestStore();
    addPlaylist(store, "p", [{ height: 720 }]);
    store.dispatch(captureOnPage(VTT, 8));
    store.dispatch(captureOnPage(VTT, 7, `${PAGE}?next=1`));
    expect(subtitlesOf(store, "p")).toHaveLength(0);
  });

  it("skips pages whose playlists already have HLS subtitles", () => {
    const store = createTestStore();
    addPlaylist(store, "master", [
      { height: 1080 },
      { type: "subtitle", language: "en", groupId: "subs" },
    ]);
    addPlaylist(store, "media", [
      { id: '["media-playlist","media"]', name: "Original stream" },
    ]);
    store.dispatch(captureOnPage("https://cdn.example.com/subs/en.vtt"));
    expect(subtitlesOf(store, "master")).toHaveLength(1);
    expect(subtitlesOf(store, "media")).toHaveLength(0);
  });

  it("limits captures per page and clears them with the playlists", () => {
    const store = createTestStore();
    for (let i = 0; i < MAX_SIDECAR_SUBTITLES_PER_PAGE + 3; i++) {
      store.dispatch(captureOnPage(`https://a.example/sub-${i}-en.vtt`));
    }
    const key = `7 ${PAGE}`;
    expect(store.getState().sidecarSubtitles.captures[key]).toHaveLength(
      MAX_SIDECAR_SUBTITLES_PER_PAGE,
    );
    store.dispatch(playlistsSlice.actions.clearPlaylists());
    expect(store.getState().sidecarSubtitles.captures).toEqual({});
  });
});

describe("playlist summaries", () => {
  const level = (playlistID: string, properties: Partial<Level>): Level => ({
    type: "stream",
    id: `${playlistID}-${Math.random()}`,
    playlistID,
    uri: "u",
    ...properties,
  });
  const master = new Playlist("master", "m", 1);
  const media = new Playlist("media", "v", 2);
  const levels = {
    master: [
      level("master", { height: 720 }),
      level("master", { height: 1080 }),
      level("master", { type: "audio" }),
      level("master", { type: "subtitle" }),
    ],
    media: [
      level("media", { id: '["media-playlist","v"]' }),
      createSidecarSubtitleLevel("media", VTT),
    ],
  };

  it("recognizes master and media playlists", () => {
    expect(summarizePlaylist(levels.master)).toEqual({
      isMaster: true,
      videoCount: 2,
      audioCount: 1,
      subtitleCount: 1,
      maxHeight: 1080,
    });
    expect(summarizePlaylist(levels.media).isMaster).toBe(false);
    expect(summarizePlaylist([]).isMaster).toBe(false);
  });

  it("lists master playlists first, newest first within each group", () => {
    const olderMaster = new Playlist("master2", "m2", 0);
    const sorted = sortPlaylistsMasterFirst([media, master, olderMaster], {
      ...levels,
      master2: [level("master2", { height: 480 })],
    });
    expect(sorted.map((playlist) => playlist.id)).toEqual([
      "master",
      "master2",
      "media",
    ]);
  });
});

describe("download commands with a separate caption file", () => {
  const playlist = new Playlist("p", "https://cdn.example.com/p.m3u8", 1);
  const video: Level = {
    type: "stream",
    id: "v",
    playlistID: "p",
    uri: "https://cdn.example.com/1080.m3u8",
    height: 1080,
  };
  const subtitle = createSidecarSubtitleLevel("p", VTT);

  it("gives the file to ffmpeg as another input", () => {
    expect(
      buildDownloadCommand({
        tool: "ffmpeg",
        playlist,
        video,
        subtitle,
        outputContainer: "mp4",
      }),
    ).toBe(
      `ffmpeg -i '${video.uri}' -i '${VTT}' -map 0:v? -map 0:a? -c copy` +
        " -map 1:s:0 -c:s srt -metadata:s:s:0 language=en 'p.mkv'",
    );
  });

  it("leaves it out of yt-dlp, which cannot fetch it", () => {
    const command = buildDownloadCommand({
      tool: "yt-dlp",
      playlist,
      video,
      subtitle,
      outputContainer: "mp4",
    });
    expect(command).not.toContain("--write-subs");
    expect(command).toContain("--merge-output-format mp4");
  });
});
