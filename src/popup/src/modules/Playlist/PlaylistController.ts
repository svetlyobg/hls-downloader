import {
  CommandTool,
  Level,
  OutputContainer,
  PlaylistStatus,
} from "@hls-downloader/core/lib/entities";
import { RootState } from "@hls-downloader/core/lib/store/root-reducer";
import {
  configSlice,
  levelInspectionsSlice,
  levelsSlice,
  playlistPreferencesSlice,
  ILevelInspectionsState,
  IPlaylistPreferencesState,
} from "@hls-downloader/core/lib/store/slices";
import { useCallback, useContext } from "react";
import { useDispatch, useSelector } from "react-redux";
import { RouterContext } from "../Navbar/RouterContext";
import { TabOptions } from "../Navbar/types";

interface ReturnType {
  status: PlaylistStatus | null;
  levels: Level[];
  downloadLevel: (
    videoId: string,
    audioLevelID?: string,
    subtitleLevelID?: string
  ) => void;
  inspections: ILevelInspectionsState;
  preferences: IPlaylistPreferencesState;
  preferredAudioLanguage: string | null;
  preferredVideoHeight: number | null;
  preferredSubtitleLanguage: string | null;
  outputContainer: OutputContainer;
  commandTool: CommandTool;
  commandCookies: boolean;
  setCommandTool: (tool: CommandTool) => void;
  setCommandCookies: (enabled: boolean) => void;
  setAudioPreference: (levelID: string) => void;
  setSubtitlePreference: (levelID: string) => void;
  inspectLevel: (levelID: string) => void;
}

const usePlaylistController = ({ id }: { id: string }): ReturnType => {
  const { setTab } = useContext(RouterContext);

  const dispatch = useDispatch();

  const status = useSelector<RootState, PlaylistStatus | null>(
    (state) => state.playlists.playlistsStatus[id]
  );
  const inspections = useSelector<RootState, ILevelInspectionsState>(
    (state) => state.levelInspections
  );
  const preferences = useSelector<RootState, IPlaylistPreferencesState>(
    (state) => state.playlistPreferences
  );
  const preferredAudioLanguage = useSelector<RootState, string | null>(
    (state) => state.config.preferredAudioLanguage
  );
  const preferredVideoHeight = useSelector<RootState, number | null>(
    (state) => state.config.preferredVideoHeight
  );
  const preferredSubtitleLanguage = useSelector<RootState, string | null>(
    (state) => state.config.preferredSubtitleLanguage
  );
  const outputContainer = useSelector<RootState, OutputContainer>(
    (state) => state.config.outputContainer ?? "mp4"
  );
  const commandTool = useSelector<RootState, CommandTool>(
    (state) => state.config.commandTool ?? "yt-dlp"
  );
  const commandCookies = useSelector<RootState, boolean>(
    (state) => state.config.commandCookies ?? false
  );
  const levels = useSelector<RootState, Level[]>((state) => {
    const list = Object.values(state.levels.levels)
      .flatMap((f) => (f ? [f] : []))
      .filter((l) => l?.playlistID === id);

    list.sort((a, b) => b?.bitrate! - a?.bitrate!);

    return list;
  });

  const downloadLevel = useCallback(
    (levelId: string, audioLevelID?: string, subtitleLevelID?: string) => {
      dispatch(
        levelsSlice.actions.download({
          levelID: levelId,
          audioLevelID,
          subtitleLevelID,
        })
      );
      setTab(TabOptions.DOWNLOADS);
    },
    [dispatch, setTab]
  );
  return {
    status,
    levels,
    downloadLevel,
    inspections,
    preferences,
    preferredAudioLanguage,
    preferredVideoHeight,
    preferredSubtitleLanguage,
    outputContainer,
    commandTool,
    commandCookies,
    setCommandTool: useCallback(
      (tool: CommandTool) => {
        dispatch(configSlice.actions.setCommandTool({ commandTool: tool }));
      },
      [dispatch]
    ),
    setCommandCookies: useCallback(
      (enabled: boolean) => {
        dispatch(
          configSlice.actions.setCommandCookies({ commandCookies: enabled })
        );
      },
      [dispatch]
    ),
    setAudioPreference: useCallback(
      (levelID: string) => {
        dispatch(
          playlistPreferencesSlice.actions.setAudioSelection({
            playlistID: id,
            levelID,
          })
        );
      },
      [dispatch, id]
    ),
    setSubtitlePreference: useCallback(
      (levelID: string) => {
        dispatch(
          playlistPreferencesSlice.actions.setSubtitleSelection({
            playlistID: id,
            levelID,
          })
        );
      },
      [dispatch, id]
    ),
    inspectLevel: useCallback(
      (levelID: string) => {
        dispatch(
          levelInspectionsSlice.actions.inspect({
            levelId: levelID,
          })
        );
      },
      [dispatch]
    ),
  };
};

export default usePlaylistController;
