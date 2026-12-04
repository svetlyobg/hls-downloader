// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { TabOptions } from "../src/modules/Navbar/types";
import useRouterController from "../src/modules/Navbar/RouterController";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Array<{ root: Root; container: HTMLDivElement }> = [];

afterEach(() => {
  for (const { root, container } of roots.splice(0)) {
    act(() => {
      root.unmount();
    });
    container.remove();
  }
  localStorage.clear();
});

function mountController() {
  const result = {} as { current: ReturnType<typeof useRouterController> };
  function Probe() {
    result.current = useRouterController();
    return null;
  }
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push({ root, container });
  act(() => {
    root.render(<Probe />);
  });
  return result;
}

describe("useRouterController", () => {
  it("starts on the Capture tab", () => {
    const controller = mountController();
    expect(controller.current.tab).toBe(TabOptions.SNIFTER);
  });

  it("switches to valid tabs", () => {
    const controller = mountController();

    act(() => controller.current.setTab(TabOptions.ABOUT));
    expect(controller.current.tab).toBe(TabOptions.ABOUT);

    act(() => controller.current.setTab(TabOptions.DOWNLOADS));
    expect(controller.current.tab).toBe(TabOptions.DOWNLOADS);
  });

  it("falls back to the Capture tab for invalid tabs", () => {
    const controller = mountController();
    act(() => controller.current.setTab(TabOptions.ABOUT));
    act(() => controller.current.setTab("invalid"));
    expect(controller.current.tab).toBe(TabOptions.SNIFTER);
  });

  it("opens on Capture again even if the last session ended on Downloads", () => {
    localStorage.setItem("view", JSON.stringify(TabOptions.DOWNLOADS));
    const first = mountController();
    act(() => first.current.setTab(TabOptions.DOWNLOADS));

    const reopened = mountController();
    expect(reopened.current.tab).toBe(TabOptions.SNIFTER);
  });
});
