import {
  createSlice,
  PayloadAction,
  Slice,
  CaseReducer,
} from "@reduxjs/toolkit";
import type { CommandTool, OutputContainer } from "../../entities";

export interface ISetConcurrencyPayload {
  concurrency: number;
}
export interface ISetSaveDialogPayload {
  saveDialog: boolean;
}

export interface ISetFetchAttemptsPayload {
  fetchAttempts: number;
}

export interface ISetPreferredAudioLanguagePayload {
  preferredAudioLanguage: string | null;
}

export interface ISetPreferredVideoHeightPayload {
  preferredVideoHeight: number | null;
}

export interface ISetPreferredSubtitleLanguagePayload {
  preferredSubtitleLanguage: string | null;
}

export interface ISetCommandToolPayload {
  commandTool: CommandTool;
}

export interface ISetCommandCookiesPayload {
  commandCookies: boolean;
}

export interface ISetMaxActiveDownloadsPayload {
  maxActiveDownloads: number;
}

export interface ISetAutoDeleteAfterSavePayload {
  autoDeleteAfterSave: boolean;
}

export interface ISetOutputContainerPayload {
  outputContainer: OutputContainer;
}

export interface IConfigState {
  concurrency: number;
  saveDialog: boolean;
  fetchAttempts: number;
  preferredAudioLanguage: string | null;
  preferredVideoHeight: number | null;
  preferredSubtitleLanguage: string | null;
  maxActiveDownloads: number;
  autoDeleteAfterSave: boolean;
  outputContainer: OutputContainer;
  commandTool: CommandTool;
  commandCookies: boolean;
}

interface IConfigReducers {
  setConcurrency: CaseReducer<
    IConfigState,
    PayloadAction<ISetConcurrencyPayload>
  >;
  setSaveDialog: CaseReducer<
    IConfigState,
    PayloadAction<ISetSaveDialogPayload>
  >;
  setFetchAttempts: CaseReducer<
    IConfigState,
    PayloadAction<ISetFetchAttemptsPayload>
  >;
  setPreferredAudioLanguage: CaseReducer<
    IConfigState,
    PayloadAction<ISetPreferredAudioLanguagePayload>
  >;
  setPreferredVideoHeight: CaseReducer<
    IConfigState,
    PayloadAction<ISetPreferredVideoHeightPayload>
  >;
  setPreferredSubtitleLanguage: CaseReducer<
    IConfigState,
    PayloadAction<ISetPreferredSubtitleLanguagePayload>
  >;
  setCommandTool: CaseReducer<
    IConfigState,
    PayloadAction<ISetCommandToolPayload>
  >;
  setCommandCookies: CaseReducer<
    IConfigState,
    PayloadAction<ISetCommandCookiesPayload>
  >;
  setMaxActiveDownloads: CaseReducer<
    IConfigState,
    PayloadAction<ISetMaxActiveDownloadsPayload>
  >;
  setAutoDeleteAfterSave: CaseReducer<
    IConfigState,
    PayloadAction<ISetAutoDeleteAfterSavePayload>
  >;
  setOutputContainer: CaseReducer<
    IConfigState,
    PayloadAction<ISetOutputContainerPayload>
  >;
  [key: string]: CaseReducer<IConfigState, PayloadAction<any>>;
}

export const initialConfigState: IConfigState = {
  concurrency: 2,
  saveDialog: false,
  fetchAttempts: 100,
  preferredAudioLanguage: null,
  preferredVideoHeight: null,
  preferredSubtitleLanguage: null,
  maxActiveDownloads: 0,
  autoDeleteAfterSave: false,
  outputContainer: "mp4",
  commandTool: "yt-dlp",
  commandCookies: false,
};

export const configSlice: Slice<IConfigState, IConfigReducers, "config"> =
  createSlice({
    name: "config",
    initialState: initialConfigState,
    reducers: {
      setConcurrency(state, action: PayloadAction<ISetConcurrencyPayload>) {
        state.concurrency = action.payload.concurrency;
      },
      setSaveDialog(state, action: PayloadAction<ISetSaveDialogPayload>) {
        state.saveDialog = action.payload.saveDialog;
      },
      setFetchAttempts(state, action: PayloadAction<ISetFetchAttemptsPayload>) {
        state.fetchAttempts = action.payload.fetchAttempts;
      },
      setPreferredAudioLanguage(
        state,
        action: PayloadAction<ISetPreferredAudioLanguagePayload>
      ) {
        state.preferredAudioLanguage = action.payload.preferredAudioLanguage;
      },
      setPreferredVideoHeight(
        state,
        action: PayloadAction<ISetPreferredVideoHeightPayload>
      ) {
        state.preferredVideoHeight = action.payload.preferredVideoHeight;
      },
      setPreferredSubtitleLanguage(
        state,
        action: PayloadAction<ISetPreferredSubtitleLanguagePayload>
      ) {
        state.preferredSubtitleLanguage =
          action.payload.preferredSubtitleLanguage;
      },
      setCommandTool(state, action: PayloadAction<ISetCommandToolPayload>) {
        state.commandTool = action.payload.commandTool;
      },
      setCommandCookies(
        state,
        action: PayloadAction<ISetCommandCookiesPayload>
      ) {
        state.commandCookies = action.payload.commandCookies;
      },
      setMaxActiveDownloads(
        state,
        action: PayloadAction<ISetMaxActiveDownloadsPayload>
      ) {
        state.maxActiveDownloads = action.payload.maxActiveDownloads;
      },
      setAutoDeleteAfterSave(
        state,
        action: PayloadAction<ISetAutoDeleteAfterSavePayload>
      ) {
        state.autoDeleteAfterSave = action.payload.autoDeleteAfterSave;
      },
      setOutputContainer(
        state,
        action: PayloadAction<ISetOutputContainerPayload>
      ) {
        state.outputContainer = action.payload.outputContainer;
      },
    },
  });
