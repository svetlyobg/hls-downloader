import { Epic } from "redux-observable";
import { EMPTY, of } from "rxjs";
import { filter, mergeMap } from "rxjs/operators";
import { RootAction, RootState } from "../store/root-reducer";
import { levelsSlice } from "../store/slices/levels-slice";
import { sidecarSubtitlesSlice } from "../store/slices/sidecar-subtitles-slice";
import { Dependencies } from "../services";
import {
  isSidecarSubtitleLevel,
  selectSidecarAttachments,
} from "../use-cases/sidecar-subtitles";

// Offers WebVTT files loaded by a page as subtitle tracks of the playlists
// captured on that page, whichever of the two arrives first.
export const attachSidecarSubtitlesEpic: Epic<
  RootAction,
  RootAction,
  RootState,
  Dependencies
> = (action$, state$) =>
  action$.pipe(
    filter(
      (action) =>
        sidecarSubtitlesSlice.actions.capture.match(action) ||
        (levelsSlice.actions.add.match(action) &&
          action.payload.levels.some(
            (level) => !isSidecarSubtitleLevel(level),
          )),
    ),
    mergeMap(() => {
      const { playlists, levels, sidecarSubtitles } = state$.value;
      const additions = selectSidecarAttachments({
        playlists: playlists.playlists,
        levels: levels.levels,
        captures: sidecarSubtitles.captures,
      });
      return additions.length
        ? of(levelsSlice.actions.add({ levels: additions }))
        : EMPTY;
    }),
  );
