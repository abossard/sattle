// @vitest-environment jsdom
// Play shows each change of the visible graph for a second, until the last one.
import { FluentProvider, webLightTheme } from "@fluentui/react-components";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runtime } from "../../src/state/runtime";
import { useStore } from "../../src/state/store";
import { Timeline } from "../../src/ui/Timeline";
import { fakeWorkspace } from "../helpers";

afterEach(() => { cleanup(); runtime.ws = null; });

describe("Timeline play", () => {
  it("asks again when a seek leaves the shown time where it was (the space keeps showing second 0)", () => {
    const hist = { cursor: 0, length: 0, patches: [], revisionAt: () => "1" };
    runtime.ws = { ...fakeWorkspace({ g: hist }), info: { graphs: [] }, source: {}, axisPoints: () => [0, 10], patchTimes: () => ({ times: [], source: "source" }), seek: () => {}, nextChange: () => ({ t: 10, revision: true }), timeline: { k: "at", t: 0 } } as never;
    useStore.setState({ time: { now: 0, following: false, first: 0, last: 10 } });
    let seeks = 0;
    // the space answers each seek at once by saying it still shows second 0: after every seek the next change is the same one as before
    const off = useStore.subscribe((s, prev) => { if (s.time.now === 10 && prev.time.now !== 10) { seeks++; useStore.setState({ time: { ...s.time, now: 0 } }); } });
    vi.useFakeTimers();
    try {
      render(<FluentProvider theme={webLightTheme}><Timeline graph="g" /></FluentProvider>);
      fireEvent.click(screen.getByRole("button", { name: "Play" }));
      for (let step = 1; step <= 3; step++) {
        act(() => { vi.advanceTimersByTime(1000); });
        expect(seeks).toBe(step);
      }
    } finally { vi.useRealTimers(); off(); }
  });
});
