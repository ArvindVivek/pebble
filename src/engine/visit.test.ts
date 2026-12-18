import { beforeEach, describe, expect, test, vi } from "vitest";
import type { Page } from "playwright";
import type { Tester } from "@/contracts/run";
import { createRun, resetRuns } from "./store";
import { runVisit } from "./tester";

vi.mock("./browser", () => ({
  newPage: vi.fn(),
  goto: vi.fn(async () => {}),
  capture: vi.fn(async () => Buffer.from("")),
  VIEWPORTS: { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } },
}));

vi.mock("./marks", () => ({
  collectMarks: vi.fn(async () => ({
    marks: [
      { n: 1, label: "Go", role: "link", rect: { x: 0, y: 0, w: 0.1, h: 0.1 }, selector: "a" },
    ],
    png: Buffer.from(""),
    clean: Buffer.from(""),
  })),
  elementListText: vi.fn(() => '1. link "Go"'),
}));

vi.mock("./model", () => ({
  callModel: vi.fn(async () => ({
    value: {
      saw: ["a link"],
      expect: "stays here",
      action: { kind: "done" },
      thought: "I am done here.",
    },
    model: "fake",
    usage: { inputTokens: 1, outputTokens: 1, cachedTokens: null },
  })),
  getUsage: vi.fn(() => ({
    calls: 1,
    failedCalls: 0,
    retries: 0,
    inputTokens: 1,
    cachedTokens: null,
    outputTokens: 1,
    models: { fake: 1 },
  })),
  ModelReplyError: class ModelReplyError extends Error {},
}));

import { newPage } from "./browser";

function fakePage(): Page {
  return {
    url: () => "http://fake.test/",
    on: vi.fn(),
    evaluate: vi.fn(async (fn: (...args: unknown[]) => unknown) => {
      const src = String(fn);
      if (src.includes("scrollY")) return 0;
      if (src.includes("__pebbleMutations")) return 0;
      if (src.includes("location.origin")) {
        return { loc: "http://fake.test/", text: "hello", inputs: 0, dialogs: 0 };
      }
      return undefined;
    }),
  } as unknown as Page;
}

describe("a quiet retest visit", () => {
  beforeEach(() => {
    resetRuns();
    vi.mocked(newPage).mockResolvedValue({
      context: { close: vi.fn(async () => {}) },
      page: fakePage(),
      device: "desktop",
    } as unknown as Awaited<ReturnType<typeof newPage>>);
  });

  test("emits no run events and leaves the run's recorded outcomes alone", async () => {
    const handle = createRun("http://fake.test/", "Test the retest path", 4);
    handle.testerOutcomes.set("w1-1", "stuck");
    const tester: Tester = {
      id: "w1-1",
      seed: "abcdef12",
      role: "Visitor",
      goal: "Get started on this site",
      situations: ["knows"],
      wave: 1,
      castReason: "A baseline tester",
    };

    const result = await runVisit({ handle, tester, quiet: true });

    expect(result.outcome).toBe("through");
    expect(handle.events).toHaveLength(0);
    expect(handle.testerOutcomes.get("w1-1")).toBe("stuck");
  });
});
