import { useState } from "react";
import { Tab, TabOptions } from "./types";

const DEFAULT_TAB = TabOptions.SNIFTER;

interface ReturnType {
  tab: Tab;
  setTab: (tab: string) => void;
}

// The tab is not persisted: every time the popup opens it starts on Capture,
// even if the last session ended on Downloads (starting a download switches
// there automatically).
const useRouterController = (): ReturnType => {
  const [tab, setTab] = useState<Tab>(DEFAULT_TAB);

  function safeSetTab(tab: string) {
    if (
      [
        TabOptions.ABOUT,
        TabOptions.DOWNLOADS,
        TabOptions.SETTINGS,
        TabOptions.SNIFTER,
      ].includes(tab as Tab)
    ) {
      setTab(tab as Tab);
    } else {
      setTab(DEFAULT_TAB);
    }
  }

  return { tab, setTab: safeSetTab };
};

export default useRouterController;
