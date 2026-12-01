import { describe, expect, it } from "vitest";
import { Level, Playlist } from "../src/entities";
import { selectBulkDownloads } from "../src/use-cases/select-bulk-downloads";
import { selectPreferredVideoLevel } from "../src/use-cases/select-preferred-video-level";
import { selectSubtitleLevel } from "../src/use-cases/select-subtitle-level";
import { configSlice, initialConfigState } from "../src/store/slices";

const level = (id: string, properties: Partial<Level> = {}): Level => ({
  type: "stream",
  id,
  playlistID: "p",
  uri: `https://example.com/${id}.m3u8`,
  ...properties,
});
const subtitle = (id: string, properties: Partial<Level> = {}) =>
  level(id, { type: "subtitle", ...properties });

describe("selectPreferredVideoLevel", () => {
  const levels = [
    level("2160", { height: 2160 }),
    level("1080-low", { height: 1080, bitrate: 2e6 }),
    level("1080-high", { height: 1080, bitrate: 4e6 }),
    level("720", { height: 720 }),
  ];

  it("keeps the first level without a preference", () => {
    expect(selectPreferredVideoLevel(levels, null)?.id).toBe("2160");
  });
  it("picks the preferred height with the highest bitrate", () => {
    expect(selectPreferredVideoLevel(levels, 1080)?.id).toBe("1080-high");
  });
  it("falls back to the best quality below the preference", () => {
    expect(selectPreferredVideoLevel(levels, 900)?.id).toBe("720");
  });
  it("uses the closest larger quality when nothing is small enough", () => {
    expect(selectPreferredVideoLevel(levels, 480)?.id).toBe("720");
  });
  it("keeps streams that declare no resolution downloadable", () => {
    expect(selectPreferredVideoLevel([level("original")], 1080)?.id).toBe(
      "original",
    );
  });
  it("handles an empty list", () => {
    expect(selectPreferredVideoLevel([], 1080)).toBeUndefined();
  });
});

describe("selectSubtitleLevel", () => {
  it.each(["en", "en-US", "EN_gb", "eng"])(
    "matches the %s language tag against the eng setting",
    (language) => {
      const levels = [
        subtitle("de", { language: "de", isDefault: true }),
        subtitle("en", { language }),
      ];
      expect(selectSubtitleLevel(levels, undefined, "eng")?.id).toBe("en");
    },
  );
  it("selects nothing without a preference or a matching language", () => {
    const levels = [subtitle("de", { language: "de", isDefault: true })];
    expect(selectSubtitleLevel(levels, undefined, null)).toBeUndefined();
    expect(selectSubtitleLevel(levels, undefined, "eng")).toBeUndefined();
  });
  it("ignores forced tracks", () => {
    const levels = [subtitle("forced", { language: "en", forced: true })];
    expect(selectSubtitleLevel(levels, undefined, "eng")).toBeUndefined();
  });
  it("prefers plain subtitles over captions", () => {
    const levels = [
      subtitle("cc", { language: "en", instreamId: "CC1", isDefault: true }),
      subtitle("sdh", {
        language: "en",
        characteristics: "public.accessibility.describes-music-and-sound",
      }),
      subtitle("plain", { language: "en" }),
    ];
    expect(selectSubtitleLevel(levels, undefined, "eng")?.id).toBe("plain");
  });
  it("lets a saved choice, including off, win over the preference", () => {
    const levels = [
      subtitle("en", { language: "en" }),
      subtitle("de", { language: "de" }),
    ];
    expect(selectSubtitleLevel(levels, "de", "eng")?.id).toBe("de");
    expect(selectSubtitleLevel(levels, "", "eng")).toBeUndefined();
    expect(selectSubtitleLevel(levels, "gone", "eng")?.id).toBe("en");
  });
});

describe("bulk downloads with preferences", () => {
  const playlists = [new Playlist("p", "https://example.com/p.m3u8", 1, "p")];
  const levels = [
    level("2160", { height: 2160 }),
    level("1080", { height: 1080 }),
    subtitle("en", { language: "en" }),
  ];

  it("applies preferred quality and subtitle language", () => {
    const [item] = selectBulkDownloads({
      playlists,
      levels,
      preferredHeight: 1080,
      preferredSubtitleLanguage: "eng",
    });
    expect(item.video?.id).toBe("1080");
    expect(item.subtitle?.id).toBe("en");
  });
  it("respects subtitles turned off for a playlist", () => {
    const [item] = selectBulkDownloads({
      playlists,
      levels,
      preferredSubtitleLanguage: "eng",
      subtitleSelections: { p: "" },
    });
    expect(item.subtitle).toBeUndefined();
  });
  it("does not exclude a playlist that only offers larger qualities", () => {
    const [item] = selectBulkDownloads({
      playlists,
      levels,
      preferredHeight: 720,
    });
    expect(item.video?.id).toBe("1080");
    expect(item.error).toBeUndefined();
  });
});

describe("preference settings", () => {
  it("stores and clears both preferences", () => {
    let state = configSlice.reducer(
      initialConfigState,
      configSlice.actions.setPreferredVideoHeight({
        preferredVideoHeight: 1080,
      }),
    );
    state = configSlice.reducer(
      state,
      configSlice.actions.setPreferredSubtitleLanguage({
        preferredSubtitleLanguage: "eng",
      }),
    );
    expect(state.preferredVideoHeight).toBe(1080);
    expect(state.preferredSubtitleLanguage).toBe("eng");
    state = configSlice.reducer(
      state,
      configSlice.actions.setPreferredVideoHeight({
        preferredVideoHeight: null,
      }),
    );
    expect(state.preferredVideoHeight).toBeNull();
  });
});
