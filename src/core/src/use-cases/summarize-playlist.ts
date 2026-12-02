import type { Level, Playlist } from "../entities";
import { isSidecarSubtitleLevel } from "./sidecar-subtitles";

export interface PlaylistSummary {
  // A master playlist lists the renditions; a media playlist is one of them.
  isMaster: boolean;
  videoCount: number;
  audioCount: number;
  subtitleCount: number;
  maxHeight?: number;
}

// getLevels wraps a captured media playlist in a single level with this ID.
export function isMediaPlaylistLevel(level: Level): boolean {
  return level.id.startsWith('["media-playlist",');
}

export function summarizePlaylist(levels: Level[] = []): PlaylistSummary {
  const heights = levels
    .filter((level) => level.type === "stream" && level.height)
    .map((level) => level.height!);
  return {
    isMaster: levels.some(
      (level) => !isMediaPlaylistLevel(level) && !isSidecarSubtitleLevel(level),
    ),
    videoCount: levels.filter((level) => level.type === "stream").length,
    audioCount: levels.filter((level) => level.type === "audio").length,
    subtitleCount: levels.filter((level) => level.type === "subtitle").length,
    maxHeight: heights.length ? Math.max(...heights) : undefined,
  };
}

export function groupLevelsByPlaylist(
  levels: Iterable<Level | null>,
): Record<string, Level[]> {
  const groups: Record<string, Level[]> = {};
  for (const level of levels) {
    if (level) (groups[level.playlistID] ??= []).push(level);
  }
  return groups;
}

// Master playlists come first, so the entry that carries every track is the
// obvious choice; within each group the newest capture comes first.
export function sortPlaylistsMasterFirst(
  playlists: Playlist[],
  levelsByPlaylist: Record<string, Level[]>,
): Playlist[] {
  const isMaster = (playlist: Playlist) =>
    summarizePlaylist(levelsByPlaylist[playlist.id]).isMaster;
  return [...playlists].sort(
    (a, b) =>
      Number(isMaster(b)) - Number(isMaster(a)) || b.createdAt - a.createdAt,
  );
}
