import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Capture, RunEvent, Tester } from "@/contracts/run";
import { demoEvents, demoFixEvents } from "@/engine/store";
import {
  DemoSession,
  FIX_MAX_GAP_MS,
  FIX_SPEED,
  RUN_MAX_GAP_MS,
  RUN_SPEED,
  pace,
  stopEvents,
  type DemoLog,
} from "./demo-session";
import { applyEvent, reduceRun } from "./run-state";

const ev = (at: number): RunEvent => ({ t: "usage", at, usage: { calls: 0, models: {}, retries: 0, failedCalls: 0, inputTokens: 0, cachedTokens: 0, outputTokens: 0 } }) as unknown as RunEvent;

describe("pace", () => {
  it("shrinks gaps, caps long ones, and keeps the order", () => {
    const paced = pace([ev(1000), ev(2000), ev(12000)], 0.5, 1500, 200);
    expect(paced.map((p) => p.delay)).toEqual([0, 500, 2000]);
    expect(paced.map((p) => p.event.at)).toEqual([200, 700, 2200]);
  });
});

describe("the recorded demo", () => {
  const events = demoEvents() ?? [];

  it("stopping mid-run ends every open visit as slowed, then finishes the run", () => {
    const mid = reduceRun(events.slice(0, Math.floor(events.length / 3)));
    const running = mid.testerOrder.filter((id) => mid.testers[id]?.status === "running");
    expect(running.length).toBeGreaterThan(0);
    const after = stopEvents(mid).reduce(applyEvent, mid);
    expect(after.phase).toBe("done");
    expect(Object.values(after.testers).some((t) => t.status === "running")).toBe(false);
    for (const id of running) expect(after.testers[id]?.status).toBe("slowed");
  });

  it("plays the whole run in under 45 seconds, short enough to show live", () => {
    const paced = pace(events, RUN_SPEED, RUN_MAX_GAP_MS);
    expect(events.length).toBeGreaterThan(100);
    expect(paced.at(-1)!.delay).toBeLessThan(45_000);
    expect(reduceRun(paced.map((p) => p.event)).phase).toBe("done");
  });

  it("has a recorded fix that ends in a verdict for every fix it offers", () => {
    const fixes = demoFixEvents();
    const state = reduceRun(events);
    expect(Object.keys(fixes).length).toBeGreaterThan(0);
    for (const [findingId, list] of Object.entries(fixes)) {
      expect(state.findings[findingId]?.fix.testable).toBe(true);
      expect(list[0].t).toBe("fix.applying");
      expect(list.at(-1)!.t).toBe("fix.verdict");
      const paced = pace(list, FIX_SPEED, FIX_MAX_GAP_MS);
      expect(paced.at(-1)!.delay).toBeLessThan(15_000);
      // Its pictures come from the demo's own captures, never the live run's.
      const applied = list.find((e) => e.t === "fix.applied");
      expect(applied && "after" in applied && applied.after?.src.startsWith("/api/runs/demo/")).toBe(true);
    }
  });
});

const CAP: Capture = { src: "/api/runs/demo/captures/a.png", src2x: "/api/runs/demo/captures/a@2x.png", width: 1280, height: 800, device: "desktop" };
const TESTER: Tester = {
  id: "t1", seed: "s", role: "Parent", goal: "Book a lesson", situations: ["new"], wave: 1, castReason: "New visitor",
};
const SMALL_LOG: DemoLog = {
  events: [
    { t: "run.started", at: 0, runId: "demo", appUrl: "https://demo.test", maxTesters: 2 },
    { t: "tester.cast", at: 100, tester: TESTER },
    { t: "run.finished", at: 200, reason: "Done", stats: { testers: 1, screens: 0, problems: 0, through: 0, slowed: 0, stuck: 1 } },
  ],
  fixes: {
    f1: [
      { t: "fix.applying", at: 0, findingId: "f1" },
      { t: "fix.applied", at: 100, findingId: "f1", after: CAP, changed: { x: 0, y: 0, w: 1, h: 1 } },
      { t: "fix.verdict", at: 200, findingId: "f1", verdict: "helped", through: 1, total: 1 },
    ],
  },
};

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

function installWindow(storage = fakeStorage()) {
  vi.stubGlobal("window", {
    setTimeout: (fn: () => void, ms?: number) => globalThis.setTimeout(fn, ms),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => globalThis.clearTimeout(id),
    sessionStorage: storage,
  });
  return storage;
}

function stubFetch(log: DemoLog) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => log })),
  );
}

describe("DemoSession", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("ends at the finished run when instant is asked for while the log is still loading", async () => {
    let release!: (log: DemoLog) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise((resolve) => {
            release = (log) => resolve({ ok: true, json: async () => log });
          }),
      ),
    );
    installWindow();
    const session = new DemoSession();
    session.start(false);
    session.start(true);
    release(SMALL_LOG);
    await vi.advanceTimersByTimeAsync(0);
    expect(session.getSnapshot().state.phase).toBe("done");
    expect(session.getSnapshot().state.eventCount).toBe(SMALL_LOG.events.length);
  });

  it("clears the pending fix when the demo is stopped", async () => {
    installWindow();
    stubFetch(SMALL_LOG);
    const session = new DemoSession();
    session.start(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(session.getSnapshot().state.phase).toBe("casting");
    session.tryFix("f1");
    expect(session.getSnapshot().fixPending).toBe("f1");
    session.stop();
    expect(session.getSnapshot().state.phase).toBe("done");
    expect(session.getSnapshot().fixPending).toBeNull();
  });

  it.each(["null", "{}", "42", '"f1"'])("ignores malformed stored fixes (%s)", async (bad) => {
    installWindow(fakeStorage({ "pebble-demo-fixes": bad }));
    stubFetch(SMALL_LOG);
    const session = new DemoSession();
    session.start(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(session.getSnapshot().state.phase).toBe("done");
    expect(session.getSnapshot().state.eventCount).toBe(SMALL_LOG.events.length);
  });

  it("replays a stored fix on an instant start", async () => {
    installWindow(fakeStorage({ "pebble-demo-fixes": '["f1"]' }));
    stubFetch(SMALL_LOG);
    const session = new DemoSession();
    session.start(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(session.getSnapshot().state.fixes.f1?.verdict).toBe("helped");
  });
});
