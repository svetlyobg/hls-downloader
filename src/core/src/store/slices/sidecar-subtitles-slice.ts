import {
  CaseReducer,
  createSlice,
  PayloadAction,
  Slice,
} from "@reduxjs/toolkit";
import {
  MAX_SIDECAR_SUBTITLES_PER_PAGE,
  sidecarPageKey,
} from "../../use-cases/sidecar-subtitles";
import { playlistsSlice } from "./playlists-slice";

export interface ICaptureSidecarSubtitlePayload {
  tabId: number;
  pageUrl: string;
  uri: string;
}

export interface ISidecarSubtitlesState {
  // WebVTT file URLs per page, keyed by sidecarPageKey(tabId, pageUrl).
  captures: Record<string, string[]>;
}

interface ISidecarSubtitlesReducers {
  capture: CaseReducer<
    ISidecarSubtitlesState,
    PayloadAction<ICaptureSidecarSubtitlePayload>
  >;
  [key: string]: CaseReducer<ISidecarSubtitlesState, PayloadAction<any>>;
}

const initialState: ISidecarSubtitlesState = {
  captures: {},
};

export const sidecarSubtitlesSlice: Slice<
  ISidecarSubtitlesState,
  ISidecarSubtitlesReducers,
  "sidecarSubtitles"
> = createSlice({
  name: "sidecarSubtitles",
  initialState,
  reducers: {
    capture(state, action: PayloadAction<ICaptureSidecarSubtitlePayload>) {
      const { tabId, pageUrl, uri } = action.payload;
      const key = sidecarPageKey(tabId, pageUrl);
      const uris = (state.captures[key] ??= []);
      if (!uris.includes(uri) && uris.length < MAX_SIDECAR_SUBTITLES_PER_PAGE) {
        uris.push(uri);
      }
    },
  },
  extraReducers(builder) {
    builder.addCase(playlistsSlice.actions.clearPlaylists, (state) => {
      state.captures = {};
    });
  },
});
