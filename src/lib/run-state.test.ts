import { describe, expect, it } from "vitest";
import type { RunEvent, Tester } from "@/contracts/run";
import { applyEvent, emptyRun, newProblemsInWave, railOrder, reduceRun, sortedFindings } from "./run-state";

const cap = (w = 1280, h = 800) => ({ src: `/c/${w}x${h}.png`, src2x: `/c/${w}x${h}@2x.png`, width: w, height: h, device: "desktop" as const });
const tester = (id: string, wave = 1): Tester => ({
  id,
  seed: `seed-${id}`,
  role: "Parent",
  goal: "Book a lesson",
  situations: ["phone"],
  wave,
  castReason: "This page has no phone layout",
});

describe("reduceRun", () => {
  it("starts empty in the casting phase", () => {
    const s = reduceRun([]);
    expect(s.phase).toBe("casting");
    expect(s.eventCount).toBe(0);
  });

  it("run.started sets identity and stays casting", () => {
    const s = reduceRun([{ t: "run.started", at: 0, runId: "r1", appUrl: "https://a.com", purpose: "p", maxTesters: 8 }]);
    expect(s).toMatchObject({ phase: "casting", runId: "r1", appUrl: "https://a.com", purpose: "p", maxTesters: 8 });
  });

  it("casting.capture stores the capture", () => {
    const s = reduceRun([{ t: "casting.capture", at: 10, capture: cap() }]);
    expect(s.capture?.width).toBe(1280);
  });

  it("casting.check appends then updates by id", () => {
    const check = { id: "phone-layout" as const, label: "No phone layout", flagged: true, evidence: "no viewport meta" };
    const s1 = reduceRun([{ t: "casting.check", at: 1, check }]);
    expect(s1.checks).toHaveLength(1);
    const s2 = applyEvent(s1, { t: "casting.check", at: 2, check: { ...check, flagged: false } });
    expect(s2.checks).toHaveLength(1);
    expect(s2.checks[0].flagged).toBe(false);
  });

  it("tester.cast adds a queued tester once", () => {
    const s1 = reduceRun([{ t: "tester.cast", at: 1, tester: tester("t1") }]);
    expect(s1.testers.t1.status).toBe("queued");
    expect(s1.testerOrder).toEqual(["t1"]);
    const s2 = applyEvent(s1, { t: "tester.cast", at: 2, tester: { ...tester("t1"), role: "Coach" } });
    expect(Object.keys(s2.testers)).toHaveLength(1);
    expect(s2.testers.t1.role).toBe("Coach");
  });

  it("tester.status moves casting to running and records the outcome", () => {
    const s1 = reduceRun([
      { t: "run.started", at: 0, runId: "r1", appUrl: "https://a.com", maxTesters: 8 },
      { t: "tester.cast", at: 1, tester: tester("t1") },
    ]);
    const s2 = applyEvent(s1, { t: "tester.status", at: 2, testerId: "t1", status: "running" });
    expect(s2.phase).toBe("running");
    const s3 = applyEvent(s2, { t: "tester.status", at: 3, testerId: "t1", status: "stuck" });
    expect(s3.testers.t1.status).toBe("stuck");
  });

  it("tester.status for an unknown tester is a no-op", () => {
    const s = applyEvent(emptyRun(), { t: "tester.status", at: 1, testerId: "ghost", status: "through" });
    expect(s.testers).toEqual({});
  });

  it("tester.frame stores the frame and promotes queued to running", () => {
    const s1 = reduceRun([{ t: "tester.cast", at: 1, tester: tester("t1") }]);
    const s2 = applyEvent(s1, {
      t: "tester.frame", at: 2, testerId: "t1", step: 3, maxSteps: 6, screenId: "home",
      capture: cap(), pointer: { x: 0.5, y: 0.5, clicked: true }, thought: "Where do I start?",
    });
    expect(s2.testers.t1.status).toBe("running");
    expect(s2.phase).toBe("running");
    expect(s2.testers.t1).toMatchObject({ step: 3, maxSteps: 6, screenId: "home", thought: "Where do I start?" });
    expect(s2.testers.t1.pointer?.clicked).toBe(true);
  });

  it("screen.seen upserts and keeps first-visit order", () => {
    const screen = (id: string, depth: number) => ({ id, title: id, path: `/${id}`, capture: cap(), depth });
    const s1 = reduceRun([
      { t: "screen.seen", at: 1, screen: screen("home", 0) },
      { t: "screen.seen", at: 2, screen: screen("lessons", 1) },
    ]);
    const s2 = applyEvent(s1, { t: "screen.seen", at: 3, screen: { ...screen("home", 0), title: "Home" } });
    expect(s2.screenOrder).toEqual(["home", "lessons"]);
    expect(Object.keys(s2.screens)).toHaveLength(2);
    expect(s2.screens.home.title).toBe("Home");
  });

  it("edge.walked merges testerIds into one edge per pair", () => {
    const s1 = reduceRun([
      { t: "edge.walked", at: 1, from: "home", to: "lessons", testerId: "t1" },
      { t: "edge.walked", at: 2, from: "home", to: "lessons", testerId: "t2" },
      { t: "edge.walked", at: 3, from: "home", to: "lessons", testerId: "t1" },
      { t: "edge.walked", at: 4, from: "lessons", to: "signup", testerId: "t2" },
    ]);
    expect(s1.edges).toEqual([
      { from: "home", to: "lessons", testerIds: ["t1", "t2"] },
      { from: "lessons", to: "signup", testerIds: ["t2"] },
    ]);
  });

  it("problem.upsert stores findings, sorts by index, and marks untestable fixes", () => {
    const finding = (id: string, index: number, testable: boolean) => ({
      id, index, title: "Start button hard to see", screenId: "lesson-2", severity: "stuck" as const,
      testerIds: ["t1"], annotations: [], quotes: [],
      fix: { kind: (testable ? "stand-out" : "add") as "stand-out" | "add", text: "Make it stand out", testable },
    });
    const s = reduceRun([
      { t: "problem.upsert", at: 1, finding: finding("f2", 2, true) },
      { t: "problem.upsert", at: 2, finding: finding("f1", 1, false) },
    ]);
    expect(sortedFindings(s).map((f) => f.id)).toEqual(["f1", "f2"]);
    expect(s.fixes.f1.state).toBe("untestable");
    expect(s.fixes.f2.state).toBe("idle");
  });

  it("problem.upsert resets an untestable fix to idle when it becomes testable", () => {
    const base = {
      id: "f2", index: 2, title: "Start button hard to see", screenId: "lesson-2", severity: "stuck" as const,
      testerIds: ["t1"], annotations: [], quotes: [],
    };
    const s1 = reduceRun([
      { t: "problem.upsert", at: 1, finding: { ...base, fix: { kind: "add", text: "Add a label", testable: false } } },
    ]);
    expect(s1.fixes.f2.state).toBe("untestable");
    const s2 = applyEvent(s1, {
      t: "problem.upsert", at: 2, finding: { ...base, fix: { kind: "stand-out", text: "Make it stand out", testable: true } },
    });
    expect(s2.fixes.f2.state).toBe("idle");
  });

  it("problem.upsert keeps the first wave that saw a problem", () => {
    const finding = {
      id: "f1", index: 1, title: "x", screenId: "home", severity: "stuck" as const,
      testerIds: ["t1"], annotations: [], quotes: [], fix: { kind: "stand-out" as const, text: "y", testable: true },
    };
    const s1 = reduceRun([
      { t: "tester.cast", at: 1, tester: tester("t1", 1) },
      { t: "tester.status", at: 2, testerId: "t1", status: "running" },
      { t: "problem.upsert", at: 3, finding },
    ]);
    expect(newProblemsInWave(s1, 1)).toBe(1);
    expect(newProblemsInWave(s1, 2)).toBe(0);
  });

  it("wave.finished records waves and the hidden estimate", () => {
    const s1 = reduceRun([{ t: "wave.finished", at: 30, wave: 1, newProblems: 3, hiddenEstimate: null }]);
    expect(s1.waves).toEqual([{ wave: 1, newProblems: 3, hiddenEstimate: null }]);
    expect(s1.hiddenEstimate).toBeNull();
    const s2 = applyEvent(s1, { t: "wave.finished", at: 60, wave: 2, newProblems: 1, hiddenEstimate: 2 });
    expect(s2.waves).toHaveLength(2);
    expect(s2.hiddenEstimate).toBe(2);
  });

  it("usage stores the latest snapshot", () => {
    const usage = { calls: 12, failedCalls: 0, retries: 1, inputTokens: 40_000, cachedTokens: 8_000, outputTokens: 3_000, models: { "glm-4.7": 12 } };
    const s = reduceRun([{ t: "usage", at: 5, usage }]);
    expect(s.usage?.calls).toBe(12);
  });

  it("run.finished ends the run with stats and a reason", () => {
    const stats = { testers: 8, screens: 5, problems: 4, through: 2, slowed: 1, stuck: 5 };
    const s = reduceRun([{ t: "run.finished", at: 58, reason: "Wave 2 found nothing new", stats }]);
    expect(s.phase).toBe("done");
    expect(s.finishReason).toBe("Wave 2 found nothing new");
    expect(s.stats).toEqual(stats);
  });

  it("run.failed fails the run with a themed message", () => {
    const s = reduceRun([{ t: "run.failed", at: 9, message: "The testers could not get in." }]);
    expect(s.phase).toBe("failed");
    expect(s.failureMessage).toBe("The testers could not get in.");
  });

  it("fix.applying marks the fix as applying", () => {
    const s = reduceRun([{ t: "fix.applying", at: 1, findingId: "f2" }]);
    expect(s.fixes.f2.state).toBe("applying");
  });

  it("fix.applied stores the after capture and changed rect", () => {
    const s = reduceRun([
      { t: "fix.applying", at: 1, findingId: "f2" },
      { t: "fix.applied", at: 2, findingId: "f2", after: cap(), changed: { x: 0.5, y: 0.6, w: 0.2, h: 0.1 } },
    ]);
    expect(s.fixes.f2).toMatchObject({ state: "ready", changed: { x: 0.5, y: 0.6, w: 0.2, h: 0.1 } });
    expect(s.fixes.f2.after?.device).toBe("desktop");
  });

  it("fix.failed marks the fix as an error but keeps the suggestion", () => {
    const s = reduceRun([
      { t: "fix.applying", at: 1, findingId: "f2" },
      { t: "fix.failed", at: 2, findingId: "f2" },
    ]);
    expect(s.fixes.f2.state).toBe("error");
  });

  it("retest.result collects one row per tester, last wins", () => {
    const s1 = reduceRun([
      { t: "retest.result", at: 1, findingId: "f2", testerId: "t1", before: "stuck", after: "through" },
      { t: "retest.result", at: 2, findingId: "f2", testerId: "t3", before: "stuck", after: "through" },
      { t: "retest.result", at: 3, findingId: "f2", testerId: "t1", before: "stuck", after: "slowed" },
    ]);
    expect(s1.fixes.f2.retests).toEqual([
      { testerId: "t3", before: "stuck", after: "through" },
      { testerId: "t1", before: "stuck", after: "slowed" },
    ]);
  });

  it("retest.result for an unknown finding still records the row", () => {
    const s = applyEvent(emptyRun(), { t: "retest.result", at: 1, findingId: "nope", testerId: "t1", before: "stuck", after: "through" });
    expect(s.fixes.nope.retests).toEqual([{ testerId: "t1", before: "stuck", after: "through" }]);
  });

  it("retest.result keeps the problem titles the tester still saw", () => {
    const s = reduceRun([
      {
        t: "retest.result", at: 1, findingId: "f2", testerId: "t1",
        before: "stuck", after: "stuck", cleared: false, seen: ["Start button hard to see", "Price hidden"],
      },
    ]);
    expect(s.fixes.f2.retests).toEqual([
      { testerId: "t1", before: "stuck", after: "stuck", cleared: false, seen: ["Start button hard to see", "Price hidden"] },
    ]);
  });

  it("fix.verdict records the verdict and the through count", () => {
    const s = reduceRun([{ t: "fix.verdict", at: 10, findingId: "f2", verdict: "helped", through: 3, total: 4 }]);
    expect(s.fixes.f2).toMatchObject({ verdict: "helped", through: 3, total: 4 });
  });

  it("retest.result and fix.verdict keep the cleared flag and count", () => {
    const s = reduceRun([
      { t: "retest.result", at: 1, findingId: "f2", testerId: "t1", before: "stuck", after: "stuck", cleared: true },
      { t: "fix.verdict", at: 2, findingId: "f2", verdict: "helped", through: 0, total: 1, cleared: 1 },
    ]);
    expect(s.fixes.f2.retests).toEqual([
      { testerId: "t1", before: "stuck", after: "stuck", cleared: true },
    ]);
    expect(s.fixes.f2.cleared).toBe(1);
  });

  it("railOrder sorts stuck before slowed before through", () => {
    const s = reduceRun([
      { t: "tester.cast", at: 1, tester: tester("t1") },
      { t: "tester.cast", at: 2, tester: tester("t2") },
      { t: "tester.cast", at: 3, tester: tester("t3") },
      { t: "tester.status", at: 4, testerId: "t1", status: "through" },
      { t: "tester.status", at: 5, testerId: "t2", status: "stuck" },
      { t: "tester.status", at: 6, testerId: "t3", status: "slowed" },
    ]);
    expect(railOrder(s).map((t) => t.id)).toEqual(["t2", "t3", "t1"]);
  });

  it("an unknown future event type is ignored instead of wiping the state", () => {
    const before = reduceRun([{ t: "tester.cast", at: 1, tester: tester("t1") }]);
    const after = applyEvent(before, { t: "future.event", at: 2 } as unknown as RunEvent);
    expect(after.phase).toBe("casting");
    expect(after.testers.t1.status).toBe("queued");
    expect(after.eventCount).toBe(before.eventCount + 1);
  });

  it("folding is deterministic: one big run reduces the same twice", () => {
    const events: RunEvent[] = [
      { t: "run.started", at: 0, runId: "r1", appUrl: "https://a.com", maxTesters: 8 },
      { t: "casting.capture", at: 1, capture: cap() },
      { t: "tester.cast", at: 2, tester: tester("t1") },
      { t: "tester.frame", at: 3, testerId: "t1", step: 1, maxSteps: 5, screenId: "home", capture: cap(), thought: "hi" },
      { t: "screen.seen", at: 4, screen: { id: "home", title: "Home", path: "/", capture: cap(), depth: 0 } },
      { t: "edge.walked", at: 5, from: "home", to: "lessons", testerId: "t1" },
      { t: "wave.finished", at: 6, wave: 1, newProblems: 1, hiddenEstimate: 1 },
      { t: "usage", at: 7, usage: { calls: 1, failedCalls: 0, retries: 0, inputTokens: 1, cachedTokens: null, outputTokens: 1, models: {} } },
      { t: "run.finished", at: 8, reason: "done", stats: { testers: 1, screens: 1, problems: 0, through: 1, slowed: 0, stuck: 0 } },
    ];
    expect(reduceRun(events)).toEqual(reduceRun(events));
    expect(reduceRun(events).phase).toBe("done");
  });
});
