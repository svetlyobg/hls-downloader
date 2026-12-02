import type {
  CommandTool,
  CookieBrowser,
  Level,
  OutputContainer,
  Playlist,
} from "../entities";
import { generateFileName } from "./generate-file-name";
import { isSidecarSubtitleLevel } from "./sidecar-subtitles";

export interface DownloadCommandOptions {
  tool: CommandTool;
  playlist: Playlist;
  video: Level;
  // Only a separate audio rendition; muxed audio travels with the video.
  audio?: Level;
  subtitle?: Level;
  outputContainer: OutputContainer;
  // ffmpeg cannot read browser cookie stores, so this only affects yt-dlp.
  cookiesFrom?: CookieBrowser | null;
}

// Single quotes are literal in PowerShell, bash and zsh alike. Values never
// contain one: URLs encode it and filenames drop it.
function quote(value: string): string {
  return `'${value}'`;
}

function quoteUrl(url: string): string {
  return quote(url.replace(/'/g, "%27"));
}

function primaryLanguage(tag?: string): string | undefined {
  return tag?.trim().split(/[-_]/)[0].toLowerCase() || undefined;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function pageReferer(playlist: Playlist): string | undefined {
  return playlist.initiator && /^https?:\/\//i.test(playlist.initiator)
    ? playlist.initiator
    : undefined;
}

function outputBaseName(
  playlist: Playlist,
  video: Level,
  container: OutputContainer,
): string {
  const name = generateFileName()(playlist, video, { container });
  return name.slice(0, -`.${container}`.length).replace(/'/g, "");
}

export function detectCookieBrowser(
  userAgent: string,
  isBrave = false,
): CookieBrowser {
  if (/firefox\//i.test(userAgent)) return "firefox";
  if (/edg(?:e|a|ios)?\//i.test(userAgent)) return "edge";
  if (/opr\//i.test(userAgent)) return "opera";
  if (/vivaldi/i.test(userAgent)) return "vivaldi";
  if (isBrave) return "brave";
  return "chrome";
}

function buildYtDlp(options: DownloadCommandOptions, container: string) {
  const { playlist, video, audio, subtitle, cookiesFrom } = options;
  const args = ["yt-dlp"];
  const language = primaryLanguage(audio?.language ?? video.language);
  const selectors: string[] = [];
  if (video.type === "audio") {
    if (language) selectors.push(`ba[language^=${language}]`);
    selectors.push("ba", "b");
  } else {
    const height = video.height;
    const best = height ? `bv*[height<=${height}]` : "bv*";
    if (language) selectors.push(`${best}+ba[language^=${language}]`);
    selectors.push(`${best}+ba`, height ? `b[height<=${height}]` : "b");
    // Mirrors the extension: fall back to another quality before failing.
    if (height) selectors.push("bv*+ba", "b");
  }
  args.push("-f", quote(selectors.join("/")));
  if (subtitle) {
    args.push(
      "--write-subs",
      "--sub-langs",
      quote(subtitle.language ? escapeRegExp(subtitle.language) : "all"),
      "--embed-subs",
    );
  }
  args.push("--merge-output-format", container);
  const referer = pageReferer(playlist);
  if (referer) args.push("--referer", quoteUrl(referer));
  if (cookiesFrom) args.push("--cookies-from-browser", cookiesFrom);
  const name = outputBaseName(playlist, video, options.outputContainer);
  // yt-dlp treats % as the start of a template field.
  args.push("-o", quote(`${name.replace(/%/g, "%%")}.%(ext)s`));
  args.push(quoteUrl(playlist.uri));
  return args.join(" ");
}

function buildFfmpeg(options: DownloadCommandOptions, container: string) {
  const { playlist, video, audio, subtitle } = options;
  const referer = pageReferer(playlist);
  const inputs = [video, audio, subtitle].filter(
    (level): level is Level => level != null,
  );
  const args = ["ffmpeg"];
  for (const input of inputs) {
    // Input options apply to the next -i only, so repeat the referer.
    if (referer) args.push("-referer", quoteUrl(referer));
    args.push("-i", quoteUrl(input.uri));
  }
  // Optional maps skip data streams such as timed ID3 metadata, which the
  // output containers cannot store.
  if (video.type === "audio") {
    args.push("-map", "0:a:0");
  } else if (audio) {
    args.push("-map", "0:v:0", "-map", "1:a:0");
  } else {
    args.push("-map", "0:v?", "-map", "0:a?");
  }
  args.push("-c", "copy");
  if (subtitle) {
    args.push("-map", `${inputs.length - 1}:s:0`, "-c:s", "srt");
    const language = primaryLanguage(subtitle.language);
    if (language) args.push(`-metadata:s:s:0`, `language=${language}`);
  }
  const name = outputBaseName(playlist, video, options.outputContainer);
  args.push(quote(`${name}.${container}`));
  return args.join(" ");
}

// Builds a ready-to-paste command that downloads the same selection with an
// external tool, which runs in PowerShell, bash or zsh.
export function buildDownloadCommand(options: DownloadCommandOptions): string {
  // yt-dlp only knows the playlist's own subtitles, not a page's separate
  // WebVTT file; ffmpeg takes that file as one more input.
  const effective =
    options.tool === "yt-dlp" &&
    options.subtitle &&
    isSidecarSubtitleLevel(options.subtitle)
      ? { ...options, subtitle: undefined }
      : options;
  const container = effective.subtitle ? "mkv" : effective.outputContainer;
  return effective.tool === "ffmpeg"
    ? buildFfmpeg(effective, container)
    : buildYtDlp(effective, container);
}
