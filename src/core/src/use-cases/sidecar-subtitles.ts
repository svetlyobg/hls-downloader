import type { Level, Playlist } from "../entities";

// Players that keep captions outside HLS load them as separate WebVTT files.
// Those files are captured per page and offered as subtitle tracks of every
// playlist captured on the same page.

const SIDECAR_ID = "sidecar-subtitle";
const VTT_TYPES = new Set(["text/vtt", "text/webvtt"]);
// Pages rarely load more than a few caption files; segment floods are not
// sidecar captions.
export const MAX_SIDECAR_SUBTITLES_PER_PAGE = 12;

const LANGUAGE_CODES = new Set(
  (
    "ar bg cs da de el en es et fa fi fr he hi hr hu id it ja ko lt lv ms nb " +
    "nl no pl pt ro ru sk sl sr sv th tr uk vi zh ara bul ces cze dan deu ger " +
    "ell gre eng spa fin fra fre heb hin hun ind ita jpn kor nld dut nor pol " +
    "por ron rum rus swe tha tur ukr vie zho chi"
  ).split(" "),
);

const LANGUAGE_NAMES: Record<string, string> = {
  arabic: "ar",
  bulgarian: "bg",
  chinese: "zh",
  czech: "cs",
  danish: "da",
  dutch: "nl",
  english: "en",
  finnish: "fi",
  french: "fr",
  german: "de",
  deutsch: "de",
  greek: "el",
  hebrew: "he",
  hindi: "hi",
  hungarian: "hu",
  italian: "it",
  japanese: "ja",
  korean: "ko",
  norwegian: "no",
  polish: "pl",
  portuguese: "pt",
  romanian: "ro",
  russian: "ru",
  spanish: "es",
  swedish: "sv",
  turkish: "tr",
  ukrainian: "uk",
  vietnamese: "vi",
};

const LANGUAGE_PARAMS = ["lang", "language", "locale", "srclang", "hl"];

export function isWebVttResponse(uri: string, contentType: string): boolean {
  try {
    const url = new URL(uri);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    const mime = contentType.split(";")[0].trim().toLowerCase();
    return VTT_TYPES.has(mime) || /\.(?:web)?vtt$/i.test(url.pathname);
  } catch {
    return false;
  }
}

function fileStem(url: URL): string {
  const last = url.pathname.split("/").filter(Boolean).pop() ?? "";
  let name = last;
  try {
    name = decodeURIComponent(last);
  } catch {
    // Keep the raw name when it is not valid percent-encoding.
  }
  return name.replace(/\.(?:web)?vtt$/i, "");
}

// HLS subtitle playlists are split into numbered WebVTT segments, which the
// page also loads. Those are not complete caption files.
export function isLikelySubtitleSegment(uri: string): boolean {
  try {
    const stem = fileStem(new URL(uri));
    return (
      /^(?:seg(?:ment)?|frag(?:ment)?|chunk|part|(?:file)?sequence)?[-_]?\d+$/i.test(
        stem,
      ) || /[-_.]\d{3,}$/.test(stem)
    );
  } catch {
    return true;
  }
}

// Reads the language from the query (?lang=en) or the file name
// (en.vtt, subs_en-US.vtt, English.vtt); returns undefined when unsure.
export function guessSubtitleLanguage(uri: string): string | undefined {
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return undefined;
  }
  for (const param of LANGUAGE_PARAMS) {
    const value = url.searchParams.get(param)?.trim();
    if (value && /^[a-z]{2,3}(?:[-_][a-z0-9]{2,4})?$/i.test(value)) {
      return value.replace("_", "-");
    }
  }
  const stem = fileStem(url);
  for (const match of stem.matchAll(/[A-Za-z]+/g)) {
    const token = match[0];
    const lower = token.toLowerCase();
    if (LANGUAGE_NAMES[lower]) return LANGUAGE_NAMES[lower];
    if (!LANGUAGE_CODES.has(lower)) continue;
    const region = stem
      .slice(match.index! + token.length)
      .match(/^[-_]([A-Za-z]{2})(?![A-Za-z])/)?.[1];
    return region ? `${lower}-${region.toUpperCase()}` : lower;
  }
  return undefined;
}

export function isSidecarSubtitleLevel(level: Level): boolean {
  return level.id.startsWith(`["${SIDECAR_ID}",`);
}

export function createSidecarSubtitleLevel(
  playlistID: string,
  uri: string,
): Level {
  let name = uri;
  try {
    name = `${fileStem(new URL(uri))}.vtt`;
  } catch {
    // Keep the URL as the name.
  }
  return {
    type: "subtitle",
    id: JSON.stringify([SIDECAR_ID, playlistID, uri]),
    playlistID,
    uri,
    // The caption file is fetched as is, without the playlist's query.
    baseUri: uri,
    language: guessSubtitleLanguage(uri),
    name: `${name} (separate file)`,
  };
}

export function sidecarPageKey(tabId: number, pageUrl: string): string {
  return `${tabId} ${pageUrl}`;
}

// Returns the sidecar subtitle levels that still have to be added. Pages whose
// playlists already carry HLS subtitles are skipped: their WebVTT requests
// are segments of those subtitle playlists.
export function selectSidecarAttachments({
  playlists,
  levels,
  captures,
}: {
  playlists: Record<string, Playlist | null>;
  levels: Record<string, Level | null>;
  captures: Record<string, string[]>;
}): Level[] {
  const byPlaylist: Record<string, Level[]> = {};
  for (const level of Object.values(levels)) {
    if (level) (byPlaylist[level.playlistID] ??= []).push(level);
  }
  const byPage: Record<string, Playlist[]> = {};
  for (const playlist of Object.values(playlists)) {
    if (!playlist || playlist.tabId == null || !playlist.initiator) continue;
    const key = sidecarPageKey(playlist.tabId, playlist.initiator);
    if (captures[key]?.length) (byPage[key] ??= []).push(playlist);
  }

  const additions: Level[] = [];
  for (const [key, pagePlaylists] of Object.entries(byPage)) {
    const hasHlsSubtitles = pagePlaylists.some((playlist) =>
      (byPlaylist[playlist.id] ?? []).some(
        (level) => level.type === "subtitle" && !isSidecarSubtitleLevel(level),
      ),
    );
    if (hasHlsSubtitles) continue;
    for (const playlist of pagePlaylists) {
      // Wait until the playlist's own tracks are known.
      if (!byPlaylist[playlist.id]?.length) continue;
      for (const uri of captures[key]) {
        const level = createSidecarSubtitleLevel(playlist.id, uri);
        if (!levels[level.id]) additions.push(level);
      }
    }
  }
  return additions;
}
