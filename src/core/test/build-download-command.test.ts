import { describe, expect, it } from "vitest";
import { Level, Playlist } from "../src/entities";
import {
  buildDownloadCommand,
  detectCookieBrowser,
} from "../src/use-cases/build-download-command";
import { configSlice, initialConfigState } from "../src/store/slices";

const BASE = "https://cdn.example.com/show";
const playlist = new Playlist(
  `${BASE}/master.m3u8?token=a'b`,
  `${BASE}/master.m3u8?token=a'b`,
  1,
  "My 100% video",
  "https://site.example.com/watch?id=1",
);
const video: Level = {
  type: "stream",
  id: "v",
  playlistID: playlist.id,
  uri: `${BASE}/1080/index.m3u8`,
  height: 1080,
  audioGroupId: "aud",
};
const audio: Level = {
  type: "audio",
  id: "a",
  playlistID: playlist.id,
  uri: `${BASE}/audio/en.m3u8`,
  language: "en-US",
  groupId: "aud",
};
const subtitle: Level = {
  type: "subtitle",
  id: "s",
  playlistID: playlist.id,
  uri: `${BASE}/subs/en.m3u8`,
  language: "en",
};

describe("buildDownloadCommand with yt-dlp", () => {
  it("selects the quality, audio language and embeds subtitles as MKV", () => {
    const command = buildDownloadCommand({
      tool: "yt-dlp",
      playlist,
      video,
      audio,
      subtitle,
      outputContainer: "mp4",
      cookiesFrom: "edge",
    });
    expect(command).toBe(
      "yt-dlp -f 'bv*[height<=1080]+ba[language^=en]/bv*[height<=1080]+ba/b[height<=1080]/bv*+ba/b'" +
        " --write-subs --sub-langs 'en' --embed-subs --merge-output-format mkv" +
        " --referer 'https://site.example.com/watch?id=1'" +
        " --cookies-from-browser edge" +
        " -o 'My 100%% video-master.%(ext)s'" +
        ` '${BASE}/master.m3u8?token=a%27b'`,
    );
  });

  it("uses the configured container and no cookies by default", () => {
    const command = buildDownloadCommand({
      tool: "yt-dlp",
      playlist: new Playlist("p", `${BASE}/master.m3u8`, 1),
      video: { ...video, height: undefined },
      outputContainer: "mp4",
    });
    expect(command).toBe(
      `yt-dlp -f 'bv*+ba/b' --merge-output-format mp4 -o 'master.%(ext)s' '${BASE}/master.m3u8'`,
    );
  });

  it("downloads audio-only streams", () => {
    const command = buildDownloadCommand({
      tool: "yt-dlp",
      playlist,
      video: audio,
      outputContainer: "mp4",
    });
    expect(command).toContain("-f 'ba[language^=en]/ba/b'");
  });
});

describe("buildDownloadCommand with ffmpeg", () => {
  it("muxes separate video, audio and subtitles into one MKV", () => {
    const command = buildDownloadCommand({
      tool: "ffmpeg",
      playlist,
      video,
      audio,
      subtitle,
      outputContainer: "mp4",
      cookiesFrom: "edge",
    });
    const referer = "-referer 'https://site.example.com/watch?id=1'";
    expect(command).toBe(
      `ffmpeg ${referer} -i '${BASE}/1080/index.m3u8'` +
        ` ${referer} -i '${BASE}/audio/en.m3u8'` +
        ` ${referer} -i '${BASE}/subs/en.m3u8'` +
        " -map 0:v:0 -map 1:a:0 -c copy -map 2:s:0 -c:s srt" +
        " -metadata:s:s:0 language=en 'My 100% video-master.mkv'",
    );
    expect(command).not.toContain("cookies");
  });

  it("keeps muxed audio and skips data streams", () => {
    const command = buildDownloadCommand({
      tool: "ffmpeg",
      playlist: new Playlist(
        "p",
        `${BASE}/master.m3u8`,
        1,
        undefined,
        "Direct",
      ),
      video,
      subtitle,
      outputContainer: "mp4",
    });
    expect(command).toBe(
      `ffmpeg -i '${BASE}/1080/index.m3u8' -i '${BASE}/subs/en.m3u8'` +
        " -map 0:v? -map 0:a? -c copy -map 1:s:0 -c:s srt" +
        " -metadata:s:s:0 language=en 'master.mkv'",
    );
  });
});

describe("detectCookieBrowser", () => {
  const chrome =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
  it.each([
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0",
      "firefox",
    ],
    [`${chrome} Edg/140.0.0.0`, "edge"],
    [`${chrome} OPR/120.0.0.0`, "opera"],
    [`${chrome} Vivaldi/7.5`, "vivaldi"],
    [chrome, "chrome"],
  ])("detects %s", (userAgent, expected) => {
    expect(detectCookieBrowser(userAgent)).toBe(expected);
  });
  it("detects Brave from its flag", () => {
    expect(detectCookieBrowser(chrome, true)).toBe("brave");
  });
});

describe("command settings", () => {
  it("defaults to yt-dlp without cookies and stores changes", () => {
    expect(initialConfigState.commandTool).toBe("yt-dlp");
    expect(initialConfigState.commandCookies).toBe(false);
    let state = configSlice.reducer(
      initialConfigState,
      configSlice.actions.setCommandTool({ commandTool: "ffmpeg" }),
    );
    state = configSlice.reducer(
      state,
      configSlice.actions.setCommandCookies({ commandCookies: true }),
    );
    expect(state.commandTool).toBe("ffmpeg");
    expect(state.commandCookies).toBe(true);
  });
});
