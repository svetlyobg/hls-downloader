import { Level } from "../entities";

// Settings store three-letter codes, while HLS manifests usually declare
// two-letter ones, optionally followed by a region such as "en-US".
const SHORT_CODES: Record<string, string> = {
  ara: "ar",
  ces: "cs",
  cze: "cs",
  dan: "da",
  deu: "de",
  ger: "de",
  ell: "el",
  gre: "el",
  eng: "en",
  fin: "fi",
  fra: "fr",
  fre: "fr",
  heb: "he",
  hin: "hi",
  hun: "hu",
  ind: "id",
  ita: "it",
  jpn: "ja",
  kor: "ko",
  nld: "nl",
  dut: "nl",
  nor: "no",
  pol: "pl",
  por: "pt",
  ron: "ro",
  rum: "ro",
  rus: "ru",
  spa: "es",
  swe: "sv",
  tha: "th",
  tur: "tr",
  ukr: "uk",
  vie: "vi",
  zho: "zh",
  chi: "zh",
};

function primaryLanguage(tag?: string | null): string | undefined {
  const code = tag?.trim().toLowerCase().split(/[-_]/)[0];
  return code ? (SHORT_CODES[code] ?? code) : undefined;
}

function selectPreferredSubtitle(
  subtitleLevels: Level[],
  preferredLanguage?: string | null,
): Level | undefined {
  const language = primaryLanguage(preferredLanguage);
  if (!language) return undefined;
  // Prefer plain subtitles over captions that also describe sounds.
  const score = (level: Level) =>
    (level.instreamId ? 0 : 8) +
    (level.characteristics?.includes("describes-music-and-sound") ? 0 : 4) +
    (level.isDefault ? 2 : 0) +
    (level.autoSelect ? 1 : 0);
  return (
    subtitleLevels
      // Forced tracks only translate occasional foreign dialogue.
      .filter(
        (level) =>
          !level.forced && primaryLanguage(level.language) === language,
      )
      .sort((a, b) => score(b) - score(a))[0]
  );
}

// A saved choice wins over the preferred language. An empty string means the
// user turned subtitles off for this playlist.
export function selectSubtitleLevel(
  subtitleLevels: Level[] = [],
  savedId?: string,
  preferredLanguage?: string | null,
): Level | undefined {
  if (savedId === "") return undefined;
  return (
    subtitleLevels.find((level) => level.id === savedId) ??
    selectPreferredSubtitle(subtitleLevels, preferredLanguage)
  );
}
