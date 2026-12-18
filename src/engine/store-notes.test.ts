import fs from "node:fs";
import type { Page } from "playwright";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./browser", () => ({
  capture: vi.fn(),
  VIEWPORTS: {
    desktop: { width: 1280, height: 800 },
    phone: { width: 390, height: 844 },
  },
}));

import { capture } from "./browser";
import { createRun, noteScreen, resetRuns, type RunHandle } from "./store";

const dirs: string[] = [];

function freshRun(): RunHandle {
  const handle = createRun("https://example.com/", undefined, 4);
  dirs.push(handle.dir);
  return handle;
}

function fakePage(url: string, title = "Home"): Page {
  return {
    url: () => url,
    evaluate: async () => title,
  } as unknown as Page;
}

afterEach(() => {
  resetRuns();
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
  vi.mocked(capture).mockReset();
});

describe("noteScreen", () => {
  it("releases the screen claim when capturing fails so a later tester can retry", async () => {
    const handle = freshRun();
    vi.mocked(capture)
      .mockRejectedValueOnce(new Error("capture timed out"))
      .mockResolvedValueOnce(Buffer.from([1, 2, 3]));

    await expect(
      noteScreen(handle, fakePage("https://example.com/"), "t1", "desktop", null),
    ).rejects.toThrow("capture timed out");
    expect(handle.screens.size).toBe(0);
    expect(handle.seenScreens.size).toBe(0);

    const id = await noteScreen(handle, fakePage("https://example.com/"), "t2", "desktop", null);
    expect(id).toBeTruthy();
    expect(handle.screens.size).toBe(1);
    expect(handle.events.filter((e) => e.t === "screen.seen")).toHaveLength(1);
  });

  it("emits a shared screen once and relaxes its depth on a shorter path", async () => {
    const handle = freshRun();
    vi.mocked(capture).mockResolvedValue(Buffer.from([1]));

    const root = await noteScreen(handle, fakePage("https://example.com/"), "t1", "desktop", null);
    const a = await noteScreen(handle, fakePage("https://example.com/a"), "t1", "desktop", root);
    const b = await noteScreen(handle, fakePage("https://example.com/b"), "t1", "desktop", a);
    expect(root).toBeTruthy();
    expect(a).toBeTruthy();
    expect(b).toBeTruthy();
    expect(handle.screens.get(b!)?.screen.depth).toBe(2);

    // A second tester starts at the root and reaches b in one step.
    const root2 = await noteScreen(handle, fakePage("https://example.com/"), "t2", "desktop", null);
    expect(root2).toBe(root);
    const b2 = await noteScreen(handle, fakePage("https://example.com/b"), "t2", "desktop", root2);
    expect(b2).toBe(b);
    expect(handle.screens.get(b!)?.screen.depth).toBe(1);

    // The screen was emitted once for the first visit and once for the depth fix.
    expect(handle.events.filter((e) => e.t === "screen.seen")).toHaveLength(4);
    const edges = handle.events.filter((e) => e.t === "edge.walked");
    expect(edges.map((e) => (e.t === "edge.walked" ? `${e.from}->${e.to}:${e.testerId}` : ""))).toEqual([
      `${root}->${a}:t1`,
      `${a}->${b}:t1`,
      `${root}->${b}:t2`,
    ]);
  });
});
