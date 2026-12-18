import { describe, expect, it } from "vitest";
import type { RunEvent } from "@/contracts/run";
import { demoEvents, demoFixEvents } from "@/engine/store";
import { FIX_MAX_GAP_MS, FIX_SPEED, RUN_MAX_GAP_MS, RUN_SPEED, pace, stopEvents } from "./demo-session";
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
