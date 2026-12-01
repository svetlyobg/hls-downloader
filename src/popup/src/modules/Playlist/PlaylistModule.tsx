import React, { useEffect, useMemo, useState } from "react";
import PlaylistView from "./PlaylistView";
import usePlaylistController from "./PlaylistController";
import { Level, Playlist } from "@hls-downloader/core/lib/entities";
import { useSelector } from "react-redux";
import { RootState } from "@hls-downloader/core/lib/store/root-reducer";
import { selectPreferredAudioLevel } from "@hls-downloader/core/lib/use-cases/select-preferred-audio-level";
import { selectPreferredVideoLevel } from "@hls-downloader/core/lib/use-cases/select-preferred-video-level";
import { selectSubtitleLevel } from "@hls-downloader/core/lib/use-cases/select-subtitle-level";
import { buildDownloadCommand } from "@hls-downloader/core/lib/use-cases/build-download-command";
import {
  cookieBrowserLabel,
  currentCookieBrowser,
} from "../../utils/cookie-browser";
export { selectPreferredAudioLevel };

const PlaylistModule = ({
  id,
  onBack,
}: {
  id: string;
  onBack?: () => void;
}) => {
  const {
    levels,
    status,
    downloadLevel,
    inspections,
    preferences,
    preferredAudioLanguage,
    preferredVideoHeight,
    preferredSubtitleLanguage,
    outputContainer,
    commandTool,
    commandCookies,
    setCommandTool,
    setCommandCookies,
    setAudioPreference,
    setSubtitlePreference,
    inspectLevel,
  } = usePlaylistController({
    id,
  });

  const playlist = useSelector<RootState, Playlist | null>(
    (state) => state.playlists.playlists[id] ?? null,
  );
  const [videoId, setVideoId] = useState<string>();
  const [audioId, setAudioId] = useState<string>();
  const [subtitleId, setSubtitleId] = useState<string>("");
  const levelDurations = useSelector(
    (state: RootState) => state.levels.durations,
  );

  const videoLevels = useMemo(
    () => levels.filter((l) => l.type === "stream"),
    [levels],
  );
  const audioLevels = useMemo(
    () => levels.filter((l) => l.type === "audio"),
    [levels],
  );
  const subtitleLevels = useMemo(
    () => levels.filter((l) => l.type === "subtitle"),
    [levels],
  );

  const selectedVideo = useMemo(
    () => videoLevels.find((v) => v.id === videoId),
    [videoLevels, videoId],
  );

  const filteredAudioLevels = useMemo(() => {
    if (!selectedVideo?.audioGroupId) {
      return audioLevels;
    }
    return audioLevels.filter((a) => a.groupId === selectedVideo.audioGroupId);
  }, [audioLevels, selectedVideo]);

  const selectedAudio = useMemo(
    () => filteredAudioLevels.find((a) => a.id === audioId),
    [filteredAudioLevels, audioId],
  );

  const storedAudioId = preferences.audioSelections[id];
  const storedSubtitleId = preferences.subtitleSelections[id];

  useEffect(() => {
    if (videoLevels.length > 0) {
      if (!videoId || !videoLevels.some((v) => v.id === videoId)) {
        setVideoId(
          selectPreferredVideoLevel(videoLevels, preferredVideoHeight)?.id,
        );
      }
    } else if (videoId) {
      setVideoId(undefined);
    }
  }, [videoLevels, videoId, preferredVideoHeight]);

  useEffect(() => {
    if (filteredAudioLevels.length > 0) {
      const preferredExisting =
        storedAudioId && filteredAudioLevels.some((a) => a.id === storedAudioId)
          ? storedAudioId
          : undefined;
      const currentValid =
        audioId && filteredAudioLevels.some((a) => a.id === audioId)
          ? audioId
          : undefined;
      const nextAudioId =
        preferredExisting ??
        currentValid ??
        selectPreferredAudioLevel(filteredAudioLevels, preferredAudioLanguage);

      if (nextAudioId && nextAudioId !== audioId) {
        setAudioId(nextAudioId);
      }
      if (nextAudioId && preferredExisting !== nextAudioId) {
        setAudioPreference(nextAudioId);
      }
    } else if (audioId) {
      setAudioId(undefined);
    }
  }, [
    filteredAudioLevels,
    audioId,
    storedAudioId,
    preferredAudioLanguage,
    setAudioPreference,
  ]);

  // An automatic pick is not saved, so later setting changes still apply.
  const defaultSubtitleId =
    selectSubtitleLevel(
      subtitleLevels,
      storedSubtitleId,
      preferredSubtitleLanguage,
    )?.id ?? "";

  // Depend on the ID alone: the level lists are rebuilt on every render, and a
  // new manual choice must not be reverted before the store has saved it.
  useEffect(() => {
    setSubtitleId(defaultSubtitleId);
  }, [defaultSubtitleId]);

  useEffect(() => {
    if (
      videoId &&
      inspections.status[videoId] !== "pending" &&
      !inspections.inspections[videoId]
    ) {
      inspectLevel(videoId);
    }
  }, [videoId, inspectLevel, inspections]);

  useEffect(() => {
    if (
      audioId &&
      inspections.status[audioId] !== "pending" &&
      !inspections.inspections[audioId]
    ) {
      inspectLevel(audioId);
    }
  }, [audioId, inspectLevel, inspections]);

  const requiresVideo = videoLevels.length > 0;
  const requiresAudio =
    Boolean(selectedVideo?.audioGroupId) && filteredAudioLevels.length > 0;
  const hasMedia = requiresVideo || requiresAudio;

  const estimate = useMemo(() => {
    const storedDuration = videoId ? (levelDurations[videoId] ?? null) : null;
    const duration = storedDuration ?? null;
    if (!duration || !selectedVideo) {
      return undefined;
    }
    const videoBitrate = selectedVideo.bitrate ?? 0;
    const audioBitrate =
      (selectedAudio?.bitrate ?? 0) ||
      (filteredAudioLevels.length > 0 ? 128_000 : 0);
    const totalBitrate = videoBitrate + audioBitrate;
    if (totalBitrate === 0) {
      return undefined;
    }
    const expectedBytes = (totalBitrate / 8) * duration;
    return {
      expectedBytes,
      storedBytes: undefined,
      totalFragments: undefined,
    };
  }, [
    levelDurations,
    videoId,
    selectedVideo,
    selectedAudio,
    filteredAudioLevels.length,
  ]);

  const selectedInspections = {
    video: videoId ? inspections.inspections[videoId] : null,
    audio: audioId ? inspections.inspections[audioId] : null,
  };
  const inspectionErrors = {
    video: videoId ? inspections.errors[videoId] : null,
    audio: audioId ? inspections.errors[audioId] : null,
  };

  const inspectionPending =
    (!!videoId && inspections.status[videoId] === "pending") ||
    (!!audioId && inspections.status[audioId] === "pending");

  const encryptionSummaries = [
    selectedVideo
      ? {
          label: "Video",
          supported: selectedInspections.video?.supported ?? true,
          method: selectedInspections.video?.method ?? null,
          keyUris: selectedInspections.video?.keyUris ?? [],
          pending: inspections.status[videoId ?? ""] === "pending",
          message:
            inspectionErrors.video ??
            selectedInspections.video?.message ??
            (selectedInspections.video?.method
              ? `${selectedInspections.video.method} encryption detected`
              : undefined),
        }
      : null,
    selectedAudio
      ? {
          label: "Audio",
          supported: selectedInspections.audio?.supported ?? true,
          method: selectedInspections.audio?.method ?? null,
          keyUris: selectedInspections.audio?.keyUris ?? [],
          pending: inspections.status[audioId ?? ""] === "pending",
          message:
            inspectionErrors.audio ??
            selectedInspections.audio?.message ??
            (selectedInspections.audio?.method
              ? `${selectedInspections.audio.method} encryption detected`
              : undefined),
        }
      : null,
  ].flatMap((entry) => (entry ? [entry] : []));

  const encryptionBlocked = encryptionSummaries.some(
    (summary) => summary.supported === false,
  );

  const canDownload =
    hasMedia &&
    (!requiresVideo || !!videoId) &&
    (!requiresAudio || !!audioId) &&
    !encryptionBlocked &&
    !inspectionPending;

  const cookieBrowser = useMemo(() => currentCookieBrowser(), []);
  const selectedSubtitle = subtitleLevels.find((s) => s.id === subtitleId);
  const primaryLevel = selectedVideo ?? selectedAudio;
  const command =
    playlist && primaryLevel
      ? buildDownloadCommand({
          tool: commandTool,
          playlist,
          video: primaryLevel,
          audio: selectedVideo && requiresAudio ? selectedAudio : undefined,
          subtitle: selectedSubtitle,
          outputContainer,
          cookiesFrom: commandCookies ? cookieBrowser : null,
        })
      : undefined;

  function onDownload() {
    if (!canDownload) return;

    const primaryId = videoId ?? audioId!;
    downloadLevel(
      primaryId,
      requiresAudio ? audioId : undefined,
      subtitleId || undefined,
    );
  }

  function handleSelectAudio(id: string) {
    setAudioId(id);
    setAudioPreference(id);
  }

  function handleSelectSubtitle(id: string) {
    setSubtitleId(id);
    setSubtitlePreference(id);
  }

  return (
    <PlaylistView
      onBack={onBack}
      playlist={playlist}
      videoLevels={videoLevels}
      audioLevels={filteredAudioLevels}
      subtitleLevels={subtitleLevels}
      selectedVideoId={videoId}
      selectedAudioId={audioId}
      selectedSubtitleId={subtitleId}
      onSelectVideo={setVideoId}
      onSelectAudio={handleSelectAudio}
      onSelectSubtitle={handleSelectSubtitle}
      onDownload={onDownload}
      canDownload={canDownload}
      status={status}
      encryptionSummaries={encryptionSummaries}
      inspectionPending={inspectionPending}
      encryptionBlocked={encryptionBlocked}
      estimate={estimate}
      command={command}
      commandTool={commandTool}
      onSelectCommandTool={setCommandTool}
      commandCookies={commandCookies}
      onToggleCommandCookies={() => setCommandCookies(!commandCookies)}
      cookieBrowserName={cookieBrowserLabel(cookieBrowser)}
    ></PlaylistView>
  );
};

export default PlaylistModule;
